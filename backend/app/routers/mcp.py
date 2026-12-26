"""The MCP server at /mcp (Streamable HTTP, stateless JSON, revision 2026-07-28 and 2025-11-25 clients), and the routes
the open window polls to carry out what the engine cannot do alone. The handler and the consent rules follow FormDeck
0.46.3's routers/mcp.py; the window queue follows FormVis 2.8.1's bridge."""
import asyncio
import base64
import hashlib
import json
import os
import re
import time
import unicodedata
import uuid
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import StreamingResponse

from app.core import config, window_key
from app.routers import characters, exports, fonts, jobs, library, trash, voice
from app.services import agent_access, agent_paths, bridge, claude_code, comfy_bridge, movies, voice_remote, voice_runtime
from app.services import ffmpeg as ff

router = APIRouter()
VERSIONS = ["2026-07-28", "2025-11-25"]
LEGACY = ["2025-06-18", "2025-03-26", "2024-11-05"]
SERVER = {"name": "formmorpheus", "title": "FormMorpheus", "version": config.VERSION}
CAPS = {"tools": {}}
LIST_CACHE = {"ttlMs": 60_000, "cacheScope": "private"}
MAX_BODY = 4 * 1024 * 1024
CONSENT_WAIT = 90.0
DECLINE_PAUSE = 120.0
WAITING_MAX = 4
ASK_ARGS_MAX = 20_000
NAME_MAX = 60
HIDDEN = frozenset({"Cc", "Cf", "Zl", "Zp", "Co", "Cs", "Cn"})
# deny and once only: a standing yes would approve every future command or generation run, whatever it carries
NO_ALWAYS = frozenset({"run_command", "comfy_generate"})
SECRET_WORDS = frozenset({"token", "secret", "password", "passwd", "credential", "auth", "bearer", "cookie", "apikey"})
KEY_WORDS = frozenset({"api", "access", "secret", "private", "signing"})
EXPORT_WAIT = 600.0
IMPORT_WAIT = 120.0
VOICE_WAIT = 600.0
SUBTITLE_WAIT = 120.0
COMFY_WAIT = 1800.0
COMFY_MODES = ["fluid", "animate", "erase", "add", "relight", "matte", "upscale"]
MAX_SUBTITLE_LINES = 2000
MAX_SUBTITLE_TEXT = 500
MAX_SRT = 400_000
LISTED_SUBTITLES = 500
MAX_IMPORT = 2 * 1024 * 1024 * 1024
EXPORT_FORMATS = ["mp4", "webm", "mov", "gif", "apng", "webp-anim", "png-frames", "jpg-frames", "webp-frames", "tiff-frames", "tga-frames", "bmp-frames",
                  "png-still", "psd", "prores-mov", "prores4444-mov", "hevc-mp4", "hevc-mov", "h264-mp4", "h264-mov"]
IMPORTS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif", ".bmp", ".tif", ".tiff", ".tga", ".heic", ".heif", ".svg",
           ".mp4", ".webm", ".mov", ".m4v", ".mkv", ".wav", ".mp3", ".m4a", ".aac", ".ogg", ".opus", ".flac", ".aif", ".aiff", ".caf",
           ".otf", ".ttf", ".ttc", ".woff", ".woff2", ".psd", ".psb", ".ora", ".kra"}
INSTRUCTIONS = ("FormMorpheus is an animation studio on this computer; its movies are .fmo files in the person's library folder. "
                "Start with get_context. list_movies, get_movie and get_movie_picture read; manage_movie creates, renames, duplicates, "
                "deletes (to Recently Deleted) and restores movies; list_characters reads the saved characters; list_voices reads the AI voices and "
                "whether each is ready; list_subtitles reads a movie's subtitles; comfy_status, comfy_workflows and comfy_job read the person's Comfy server, "
                "and comfy_generate makes video with it; transform_content moves, scales, skews or turns one content (get_movie gives each id), and "
                "retime_keys stretches or squeezes its keys in time (get_movie lists them); export_movie, import_file, add_character, add_voice, "
                "set_subtitles, comfy_generate, transform_content and retime_keys are carried out by the open "
                "FormMorpheus window after the person agrees there. list_commands lists the other commands and run_command runs one. Changes need the "
                "person's yes: outside agents are off until they allow them in the window.")
NO_WINDOW = "Open FormMorpheus first: the FormMorpheus window does this ({what}), and none is open. Ask the person to open FormMorpheus, then retry."
CHOICE_WORDS = {"ask": "off until the person allows them (a change asks in the window when it is open)", "allowed": "allowed", "blocked": "blocked"}
OFF = ("Outside agents are off in FormMorpheus, so nothing was changed. Ask the person to open FormMorpheus and allow outside agents "
       "(the question in its window, or Preferences), then retry.")
BLOCKED = "The person has blocked agents in FormMorpheus, so nothing was done. They can change it in Preferences."
DECLINED = "The person did not allow this in FormMorpheus just now. Ask them first, then retry."


class ToolError(Exception):
    pass


class Agent:
    def __init__(self, name: str, inapp: bool) -> None:
        self.name = name
        self.inapp = inapp


SESSIONS: dict[str, str] = {}
_declined: dict[str, float] = {}
ALWAYS_TOOLS: set[str] = set()   # "always" answers, per tool, in memory for this engine run, for any outside agent
_waiting = [0]
HINTS = ("readOnlyHint", "destructiveHint", "idempotentHint", "openWorldHint")


def _tool(name: str, kind: str, title: str, description: str, props: dict, required: list[str] | None = None, *,
          readOnlyHint: bool, destructiveHint: bool, idempotentHint: bool, openWorldHint: bool) -> dict:
    """Every tool states all four hints; a tool that could be read as both harmless and destructive does not load."""
    hints = {"readOnlyHint": readOnlyHint, "destructiveHint": destructiveHint, "idempotentHint": idempotentHint, "openWorldHint": openWorldHint}
    bad = [k for k, v in hints.items() if not isinstance(v, bool)]
    if bad:
        raise TypeError(f"tool {name}: {', '.join(bad)} must be true or false")
    if readOnlyHint and destructiveHint:
        raise ValueError(f"tool {name} cannot be both read-only and destructive")
    if readOnlyHint != (kind == "reads"):
        raise ValueError(f"tool {name}: readOnlyHint must match its class {kind}")
    if not isinstance(title, str) or not title.strip() or title == name:
        raise ValueError(f"tool {name} needs a human title")
    unknown = sorted(set(required or []) - set(props))
    if unknown:
        raise ValueError(f"tool {name} requires arguments it does not list: {', '.join(unknown)}")
    return {"name": name, "title": title, "description": description,
            "inputSchema": {"type": "object", "properties": props, "required": required or [], "additionalProperties": False},
            "annotations": {"title": title, **hints}, "_kind": kind}


def _command(name: str, kind: str, description: str, props: dict, required: list[str] | None = None) -> dict:
    return {"id": name, "kind": kind, "description": description, "params": {"type": "object", "properties": props, "required": required or []}}


_S = {"type": "string"}
_INT = {"type": "integer"}
_MOVIE = {"type": "string", "description": "A movie's name, as list_movies gives it"}
_CHARACTER = {"type": "string", "description": "A saved character's name, as list_characters gives it"}
TOOLS = [
    _tool("get_context", "reads", "Show FormMorpheus and how it stands", "Reads what FormMorpheus is and how it stands: the version, the library folder, whether the window is open, "
          "whether outside agents are allowed, and whether ffmpeg is found and which encoders it has.", {},
          readOnlyHint=True, destructiveHint=False, idempotentHint=True, openWorldHint=False),
    _tool("list_movies", "reads", "List the movie library", "Reads the movie library: each movie's name, last change, file size, tags and stack. query narrows by words in the name.",
          {"query": _S, "stack": {"type": "string", "description": "Only the movies in this stack"}},
          readOnlyHint=True, destructiveHint=False, idempotentHint=True, openWorldHint=False),
    _tool("get_movie", "reads", "Read one movie's details", "Reads one movie's metadata from its file without loading its media: size, frame rate, length, tracks with their content, "
          "counts by kind, assets, and whether it has a poster, a preview and saved history.", {"movie": _MOVIE}, ["movie"],
          readOnlyHint=True, destructiveHint=False, idempotentHint=True, openWorldHint=False),
    _tool("get_movie_picture", "reads", "Show a movie's poster and preview", "Reads a movie's poster, and its preview frame when the file carries one, as PNG pictures.",
          {"movie": _MOVIE, "which": {"type": "string", "enum": ["poster", "preview", "both"], "description": "Default both"}}, ["movie"],
          readOnlyHint=True, destructiveHint=False, idempotentHint=True, openWorldHint=False),
    _tool("list_characters", "reads", "List the saved characters", "Reads the saved characters (the Characters library): each character's name, last change and file size. "
          "query narrows by words in the name.", {"query": _S},
          readOnlyHint=True, destructiveHint=False, idempotentHint=True, openWorldHint=False),
    _tool("manage_movie", "changes", "Create, rename, copy, delete or restore a movie", "Changes the library: create makes an empty movie (name, width, height, fps, seconds), rename gives a movie a new name (to), "
          "duplicate copies it, delete moves it to Recently Deleted (it is never erased here), restore brings a deleted movie back (movie is its name or "
          "the id list_deleted gives). Each change asks the person in the FormMorpheus window (deny, once, or always for that change until FormMorpheus "
          "restarts) unless they allowed outside agents in Preferences.",
          {"action": {"type": "string", "enum": ["create", "rename", "duplicate", "delete", "restore"]}, "movie": _MOVIE,
           "to": {"type": "string", "description": "rename: the new name"}, "name": {"type": "string", "description": "create: the new movie's name"},
           "width": {"type": "integer", "minimum": 16, "maximum": 3840}, "height": {"type": "integer", "minimum": 16, "maximum": 3840},
           "fps": {"type": "number", "minimum": 1, "maximum": 120}, "seconds": {"type": "number", "minimum": 0.05, "maximum": 3600}},
          ["action"],
          readOnlyHint=False, destructiveHint=True, idempotentHint=False, openWorldHint=False),
    _tool("export_movie", "asks", "Export a movie to a file", "Asks first: the person approves in the FormMorpheus window, which then renders the movie and writes the file to the app's "
          "Exports folder, under a new name when one is taken (an export never replaces a file). Formats the browser cannot encode go through the person's "
          "ffmpeg (get_context says which it has). from and to are movie frames, to not included; size, range, quality and sound default to the movie's own. "
          "Waits up to 90 seconds for the answer and 10 minutes for the export.",
          {"movie": _MOVIE, "format": {"type": "string", "enum": EXPORT_FORMATS}, "width": _INT, "height": _INT, "from": _INT, "to": _INT,
           "quality": {"type": "string", "enum": ["low", "medium", "high", "very-high"]}, "audio": {"type": "boolean"},
           "name": {"type": "string", "description": "The file's name without its extension (default the movie's)"}},
          ["movie", "format"],
          readOnlyHint=False, destructiveHint=True, idempotentHint=False, openWorldHint=False),
    _tool("import_file", "asks", "Import a file into a movie", "Asks first: the person approves in the FormMorpheus window, which then imports a picture, video, sound or font file into "
          "a movie and saves it. path is a full path exactly as it is (no spaces around it, no ~ or ..) to one plain file inside the library folder "
          "(get_context gives it). at is the movie frame to place it at. Waits up to 90 seconds for the answer and 2 minutes for the import.",
          {"path": _S, "movie": _MOVIE, "at": {"type": "integer", "minimum": 0}, "track": {"type": "string", "description": "A track's name (default the top track when it has room there, else a new track)"}},
          ["path", "movie"],
          readOnlyHint=False, destructiveHint=False, idempotentHint=False, openWorldHint=False),
    _tool("add_character", "asks", "Add a saved character to a movie", "Asks first: the person approves in the FormMorpheus window, which then adds a saved character to the movie open "
          "there (or to movie, which it opens) at the playhead, as one group with its own copy of every part, and saves the movie. character is a name "
          "from list_characters; at is the movie frame to place it at instead of the playhead. Waits up to 90 seconds for the answer and 2 minutes for the work.",
          {"character": _CHARACTER, "movie": {"type": "string", "description": "A movie's name, as list_movies gives it (default the movie open in the window)"},
           "at": {"type": "integer", "minimum": 0}},
          ["character"],
          readOnlyHint=False, destructiveHint=False, idempotentHint=False, openWorldHint=False),
    _tool("list_voices", "reads", "List the AI voices", "Reads the AI voices: for each engine (builtin, the built-in voice; local, a voice app on this computer; online, an online voice "
          "with the person's own key) whether it is ready, why not when it is not, and its voices when it is. engine narrows to one; online asks the online service.",
          {"engine": {"type": "string", "enum": ["builtin", "local", "online"], "description": "Default all three"}},
          readOnlyHint=True, destructiveHint=False, idempotentHint=True, openWorldHint=True),
    _tool("add_voice", "asks", "Speak a line with an AI voice", "Asks first: the person approves in the FormMorpheus window, which then speaks text with an AI voice, places the sound on "
          "the Timeline of the movie open there (or of movie, which it opens) at the playhead, and saves the movie. engine is builtin (default), local or "
          "online; voice is an id from list_voices; language (the built-in voice, default en-us) and speed (0.5 to 2, not online) shape the speech; model "
          "picks the local or online model; at is the movie frame to place it at instead of the playhead. text is at most 10000 characters, 2000 online, "
          "and online sends it to the online service. Waits up to 90 seconds for the answer and 10 minutes for the work.",
          {"text": {"type": "string", "maxLength": 10000, "description": "The words to speak"}, "engine": {"type": "string", "enum": ["builtin", "local", "online"]},
           "voice": {"type": "string", "description": "A voice's id, as list_voices gives it (default the engine's own)"},
           "language": {"type": "string", "description": "The built-in voice's language, as list_voices gives it (default en-us)"},
           "speed": {"type": "number", "minimum": 0.5, "maximum": 2}, "model": _S,
           "movie": {"type": "string", "description": "A movie's name, as list_movies gives it (default the movie open in the window)"},
           "at": {"type": "integer", "minimum": 0}},
          ["text"],
          readOnlyHint=False, destructiveHint=False, idempotentHint=False, openWorldHint=True),
    _tool("list_subtitles", "reads", "Read a movie's subtitles", "Reads a movie's subtitles from its file without the window: whether the video shows them, their look (font, size as a percent "
          "of the movie's height, position, color, band behind the words) and each line with its id, start and end in seconds and in movie frames "
          "(end not included), and its text. At most 500 lines, with a count of the rest.", {"movie": _MOVIE}, ["movie"],
          readOnlyHint=True, destructiveHint=False, idempotentHint=True, openWorldHint=False),
    _tool("set_subtitles", "asks", "Change a movie's subtitles", "Asks first: the person approves in the FormMorpheus window, which then changes the subtitles of the movie open there "
          "(or of movie, which it opens) and saves the movie. lines (start and end in seconds) or srt (the text of a .srt or .vtt file) give the lines; mode "
          "replace (default) puts them in place of every line, add keeps the others. from_voices makes lines from every sound an AI voice spoke. show "
          "turns them on or off in the video; style sets their look. Give at least one of lines, srt, show, from_voices or style. At most 2000 lines. "
          "The question shows every argument in full, so a call whose arguments pass 20000 characters is refused: send long subtitles in parts with mode add. "
          "Waits up to 90 seconds for the answer and 2 minutes for the work.",
          {"movie": {"type": "string", "description": "A movie's name, as list_movies gives it (default the movie open in the window)"},
           "lines": {"type": "array", "maxItems": MAX_SUBTITLE_LINES, "items": {"type": "object", "properties": {
               "start": {"type": "number", "minimum": 0, "description": "Seconds"}, "end": {"type": "number", "description": "Seconds, after start"},
               "text": {"type": "string", "maxLength": 500}}, "required": ["start", "end", "text"]}},
           "srt": {"type": "string", "maxLength": MAX_SRT, "description": "The text of a .srt or .vtt file, instead of lines"},
           "mode": {"type": "string", "enum": ["replace", "add"], "description": "Default replace"},
           "show": {"type": "boolean", "description": "Show the subtitles in the video and in every export"},
           "from_voices": {"type": "boolean", "description": "Make lines from every sound an AI voice spoke"},
           "style": {"type": "object", "properties": {"font": {"type": "string", "description": "A font family, as list_fonts or the Text card names it"},
                     "size": {"type": "number", "minimum": 2, "maximum": 15, "description": "Percent of the movie's height"},
                     "position": {"type": "string", "enum": ["top", "middle", "bottom"]}, "color": {"type": "string", "description": "#rrggbb"},
                     "band": {"type": "boolean", "description": "A dark band behind the words"}}, "additionalProperties": False}},
          readOnlyHint=False, destructiveHint=False, idempotentHint=False, openWorldHint=False),
    _tool("comfy_status", "reads", "Check the Comfy server", "Reads the person's Comfy server without the window: its address, whether FormMorpheus can reach it, whether the "
          "generation pack is installed and recent enough, its memory profile and device, and whether a sign-in key is stored. Nothing is changed.", {},
          readOnlyHint=True, destructiveHint=False, idempotentHint=True, openWorldHint=True),
    _tool("comfy_workflows", "reads", "List the Comfy workflows", "Reads the generation workflows the Comfy server offers: each one's id, title, what it makes, its slots (name, type, "
          "default, limits) and whether everything it needs is installed there, with what is missing when not. Needs the pack installed.", {},
          readOnlyHint=True, destructiveHint=False, idempotentHint=True, openWorldHint=True),
    _tool("comfy_job", "reads", "Read a Comfy job", "Reads one Comfy job by its id: its state (queued, running, done, failed, cancelled), progress, the result files when it is done, "
          "and the reason when it failed. Nothing is changed.",
          {"job": {"type": "string", "description": "A job id such as job_ followed by 24 hex digits"}}, ["job"],
          readOnlyHint=True, destructiveHint=False, idempotentHint=True, openWorldHint=True),
    _tool("comfy_generate", "asks", "Generate video with Comfy", "Asks first: the person approves in the FormMorpheus window, which then sends the blocks selected on its Timeline (and their "
          "drawings or keyframes) to the Comfy server, waits for the job, and places the results on new tracks at the source's start, in the movie open there "
          "(or in movie, which it opens), then saves the movie. mode: fluid (a shot from flipbook keyframes), animate (a drawing), erase, add or relight "
          "(on a video block, from a drawing at its first frame), matte or upscale. prompt and seed are optional; slots sets other plain values of the workflow, "
          "as comfy_workflows lists them. The Comfy server must be ready for that mode. Waits up to 90 seconds for the answer and 30 minutes for the work.",
          {"mode": {"type": "string", "enum": COMFY_MODES}, "prompt": {"type": "string", "maxLength": 4000, "description": "What to make"},
           "seed": {"type": "integer", "minimum": 0, "maximum": 2147483647}, "slots": {"type": "object", "description": "Other plain slot values by slot name"},
           "movie": {"type": "string", "description": "A movie's name, as list_movies gives it (default the movie open in the window)"}},
          ["mode"],
          readOnlyHint=False, destructiveHint=False, idempotentHint=False, openWorldHint=True),
    _tool("transform_content", "asks", "Move, scale, skew or turn a content", "Asks first: the person approves in the FormMorpheus window, which then sets one content's "
          "Move and Scale values in the movie open there (or in movie, which it opens) and saves the movie. content is a content's id from get_movie, or a name "
          "only one content has (a group's parts included). x and y are the move in movie pixels from the frame's centre; scale_x and scale_y are percent of the "
          "content's own size (unequal for squash and stretch, negative to mirror); skew_x and skew_y slant it in degrees (at most 85 either way); rotation is "
          "degrees. frame is the movie frame (default the playhead). mode key writes Move keys at that frame, base sets the unkeyed transform, auto (default) keys "
          "a content that already has Move keys and sets the transform of one that has none. Give at least one value. The answer gives the values shown "
          "afterwards. Waits up to 90 seconds for the answer and 2 minutes for the work.",
          {"content": {"type": "string", "description": "A content's id, as get_movie gives it, or a name only one content has"},
           "movie": {"type": "string", "description": "A movie's name, as list_movies gives it (default the movie open in the window)"},
           "frame": {"type": "integer", "minimum": 0, "description": "Movie frame (default the playhead)"},
           "mode": {"type": "string", "enum": ["auto", "key", "base"], "description": "Default auto"},
           "x": {"type": "number", "minimum": -20000, "maximum": 20000}, "y": {"type": "number", "minimum": -20000, "maximum": 20000},
           "scale_x": {"type": "number", "minimum": -2000, "maximum": 2000, "description": "Percent"},
           "scale_y": {"type": "number", "minimum": -2000, "maximum": 2000, "description": "Percent"},
           "skew_x": {"type": "number", "minimum": -85, "maximum": 85, "description": "Degrees"},
           "skew_y": {"type": "number", "minimum": -85, "maximum": 85, "description": "Degrees"},
           "rotation": {"type": "number", "minimum": -3600, "maximum": 3600, "description": "Degrees"}},
          ["content"],
          readOnlyHint=False, destructiveHint=False, idempotentHint=True, openWorldHint=False),
    _tool("retime_keys", "asks", "Stretch or squeeze a content's keys in time", "Asks first: the person approves in the FormMorpheus window, which then spreads or "
          "squeezes one content's keyframes in time, as an Alt-drag of picked keys does in Channels and the Sequencer, and saves the movie. content is a content's "
          "id from get_movie, or a name only one content has. get_movie lists each content's keys per lane, in frames counted from the content's own start; lane "
          "takes one lane (default every lane but time), from and to take only the keys between those frames. Give percent (200 doubles the time between the first "
          "and last key, 50 halves it) or length (frames from the first key to the last, both counted). keep start (default) holds the first key where it is, end "
          "the last. Keys land on whole frames, keep their values and eases, and never leave the content or meet; a change that would is refused. Waits up to 90 "
          "seconds for the answer and 2 minutes for the work.",
          {"content": {"type": "string", "description": "A content's id, as get_movie gives it, or a name only one content has"},
           "movie": {"type": "string", "description": "A movie's name, as list_movies gives it (default the movie open in the window)"},
           "lane": {"type": "string", "maxLength": 64, "description": "A lane as get_movie names it, such as move or opacity (default every lane but time)"},
           "from": {"type": "integer", "minimum": 0, "description": "Only keys at or after this frame, counted from the content's start"},
           "to": {"type": "integer", "minimum": 0, "description": "Only keys at or before this frame, counted from the content's start"},
           "percent": {"type": "number", "exclusiveMinimum": 0, "maximum": 10000, "description": "New time between the first and last key, percent of now"},
           "length": {"type": "integer", "minimum": 2, "maximum": 100000, "description": "New span in frames, the first and last key both counted"},
           "keep": {"type": "string", "enum": ["start", "end"], "description": "The key that stays: the first (default) or the last"}},
          ["content"],
          readOnlyHint=False, destructiveHint=False, idempotentHint=False, openWorldHint=False),
    _tool("list_commands", "reads", "List the other commands", "Reads the commands that are not tools: id, class (reads, changes the library) and what each does; id returns one with its parameters.",
          {"id": _S},
          readOnlyHint=True, destructiveHint=False, idempotentHint=True, openWorldHint=False),
    _tool("run_command", "changes", "Run one of the other commands", "Changes the library or reads, as the command's class says: runs one command from list_commands with its params. "
          "A command that changes the library asks the person each time (deny or once) unless they allowed outside agents in Preferences.",
          {"id": _S, "params": {"type": "object"}}, ["id"],
          readOnlyHint=False, destructiveHint=True, idempotentHint=False, openWorldHint=False),
]
COMMANDS = [
    _command("list_deleted", "reads", "Reads Recently Deleted: each item's id, name, kind (movie, character or export), when it was deleted and the days left before it goes.", {}),
    _command("list_exports", "reads", "Reads the Exports folder: each file's name, kind, size and last change.", {}),
    _command("list_stacks", "reads", "Reads the stacks of the library and the movies in each.", {}),
    _command("export_capabilities", "reads", "Reads what the person's ffmpeg can encode for the engine's export jobs: H.264, ProRes, ProRes 4444 and HEVC, each with the reason when it cannot.", {}),
    _command("list_fonts", "reads", "Reads the fonts added to FormMorpheus: file name and family.", {}),
    _command("set_tags", "changes", "Changes the library: sets a movie's tags (at most 12, each at most 32 characters); an empty list removes them.",
             {"movie": _MOVIE, "tags": {"type": "array", "items": _S}}, ["movie", "tags"]),
    _command("set_stack", "changes", "Changes the library: puts a movie into a stack (made when it does not exist yet), or takes it out with an empty stack.",
             {"movie": _MOVIE, "stack": _S}, ["movie", "stack"]),
]
NAMES = {t["name"]: t for t in TOOLS}
CMDS = {c["id"]: c for c in COMMANDS}
LISTED = [{k: v for k, v in t.items() if k != "_kind"} for t in TOOLS]


def _ok(text: str, data: dict | None = None, extra: list | None = None) -> dict:
    out = {"content": [{"type": "text", "text": text}, *(extra or [])]}
    if data is not None:
        out["structuredContent"] = data
    return out


def _fail(text: str) -> dict:
    return {"content": [{"type": "text", "text": text}], "isError": True}


def _inside(path: Path, folder: Path) -> bool:
    try:
        real, root = path.resolve(), folder.resolve()
    except OSError:
        return False
    return real == root or root in real.parents


def _movie(raw) -> Path:
    name = str(raw or "").strip()
    if not name:
        raise ToolError("Give movie, a movie's name from list_movies.")
    try:
        stem = library.clean_name(name)
    except HTTPException:
        raise ToolError(f"{name} cannot be a movie's name.") from None
    found = library.find_movie(stem)
    if found is None or not _inside(found, config.library_dir()):
        raise ToolError(f"There is no movie named {stem} in the library. list_movies gives the names.")
    return found


def _character(raw) -> Path:
    name = str(raw or "").strip()
    if not name:
        raise ToolError("Give character, a saved character's name from list_characters.")
    try:
        path = characters.character_path(name)
    except HTTPException:
        raise ToolError(f"{name} cannot be a character's name.") from None
    if not path.is_file():
        raise ToolError(f"There is no saved character named {path.stem}. list_characters gives the names.")
    return path


def _when(t: float) -> str:
    return time.strftime("%Y-%m-%d %H:%M", time.localtime(t))


def _size(n: int) -> str:
    return f"{n / 1048576:.1f} MB" if n >= 1048576 else f"{max(1, n // 1024)} KB"


def _shown(value) -> str:
    """Every argument as the person reads it: control, format, separator, private-use and unassigned characters are
    written as escapes, so an argument cannot draw a fake line or hide text in the question."""
    text = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, default=str)
    return "".join(f"\\u{{{ord(ch):04x}}}" if unicodedata.category(ch) in HIDDEN else ch for ch in text)


def _shown_path(path) -> str:
    return "".join(f"\\u{{{ord(ch):04x}}}" if unicodedata.category(ch).startswith("M") else ch for ch in _shown(str(path)))


def _ask_name(a: Agent) -> str:
    if a.inapp:
        return ""
    name = _shown(unicodedata.normalize("NFKC", str(a.name or "").strip()))[:NAME_MAX]
    return f"Outside agent: {name or 'unnamed'}"


def _words(name: str) -> list[str]:
    spaced = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", str(name))
    return [w.lower() for w in re.split(r"[\s_\-]+", spaced) if w]


def secret_name(name: str) -> bool:
    words = _words(name)
    flat = re.sub(r"[\W_]+", "", str(name)).lower()
    return (any(w in SECRET_WORDS for w in words) or any(a in KEY_WORDS and b == "key" for a, b in zip(words, words[1:]))
            or any(w in flat for w in SECRET_WORDS | {f"{k}key" for k in KEY_WORDS}))


def _fingerprint(value) -> str:
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, default=str).encode("utf-8")
    return f"(hidden, fingerprint {hashlib.sha256(raw).hexdigest()[:8]})"


def _hide_secrets(value):
    if isinstance(value, dict):
        return {k: _fingerprint(v) if secret_name(k) else _hide_secrets(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_hide_secrets(v) for v in value]
    return value


def carries_secret(value) -> bool:
    if isinstance(value, dict):
        return any(secret_name(k) or carries_secret(v) for k, v in value.items())
    if isinstance(value, list):
        return any(carries_secret(v) for v in value)
    return False


def _describe_args(args: dict) -> str:
    parts = [f"{_shown(k)}={_shown(v)}" for k, v in _hide_secrets(args).items()]
    return ", ".join(parts) if parts else "no arguments"


def _asked(what: str, name: str, args: dict) -> str:
    return f"{_shown(what)} (tool {name}: {_describe_args(args)})"


def _always_key(name: str, args: dict) -> str:
    """What an "always" answer covers: the tool, or for manage_movie the one action, never the agent's name."""
    if name == "manage_movie":
        return f"{name} {args.get('action')}"
    return name


def _always_allowed(kind: str, name: str, args: dict) -> bool:
    return kind == "changes" and name not in NO_ALWAYS and not carries_secret(args)


async def _gate(a: Agent, kind: str, what: str, name: str = "", args: dict | None = None) -> str | None:
    args = args or {}
    choice = agent_access.choice()
    if choice == "blocked":
        return BLOCKED
    if kind == "reads":
        return None
    live = bridge.live()
    if kind == "asks" and not live:
        return NO_WINDOW.format(what=what)
    key = _always_key(name, args)
    if kind == "changes" and (a.inapp or choice == "allowed" or (key in ALWAYS_TOOLS and not carries_secret(args))):
        return None
    if not live:
        return OFF
    if time.monotonic() < _declined.get(key, 0.0):
        return DECLINED
    question = _asked(what, name, args)
    if len(question) + len(_ask_name(a)) > ASK_ARGS_MAX:
        return (f"The arguments to {name} are too long to show the person in full in one question ({len(question):,} characters, at most "
                f"{ASK_ARGS_MAX:,}), so nothing was done. Split the work into smaller calls, then retry.")
    if _waiting[0] >= WAITING_MAX:
        return f"FormMorpheus already has {WAITING_MAX} questions waiting for the person. Wait for them to answer, then retry."
    # exports, imports and the other window jobs ask every time; only library changes can be allowed always
    offers = ["deny", "once", "always"] if _always_allowed(kind, name, args) else ["deny", "once"]
    _waiting[0] += 1
    try:
        said = await bridge.ask(_ask_name(a), question, offers, CONSENT_WAIT)
    finally:
        _waiting[0] -= 1
    if said is None:
        return f"Nobody answered in the FormMorpheus window within {int(CONSENT_WAIT)} seconds, so nothing was done. Ask the person to answer there, then retry."
    if said == "deny" or said not in offers:
        _declined[key] = time.monotonic() + DECLINE_PAUSE
        return "The person said no in the FormMorpheus window, so nothing was done."
    if said == "always":
        ALWAYS_TOOLS.add(key)
    return None


async def _window(a: Agent, kind: str, payload: dict, what: str, wait: float, file: object | None = None, args: dict | None = None) -> dict:
    refused = await _gate(a, "asks", what, kind, args if args is not None else payload)
    if refused:
        raise ToolError(refused)
    if not bridge.live():
        raise ToolError(NO_WINDOW.format(what=what))
    out = await bridge.call(kind, payload, wait, file)
    if out is None:
        raise ToolError(f"The FormMorpheus window did not finish within {int(wait // 60)} minutes, so the request was dropped. Check the window, then retry.")
    if not out.get("ok"):
        raise ToolError(str(out.get("error") or "The FormMorpheus window could not do it."))
    return out


async def t_get_context(a: Agent, args: dict) -> dict:
    info = await asyncio.to_thread(ff.probe)
    access = agent_access.state()
    count = len(await asyncio.to_thread(lambda: library.list_projects()["items"]))
    data = {"app": "FormMorpheus", "version": config.VERSION, "library": str(config.library_dir()), "exports": str(config.exports_dir()), "movies": count,
            "window": bridge.live(), "outsideAgents": access["choice"], "inApp": a.inapp, "client": a.name,
            "ffmpeg": {"found": info is not None, "version": info.version if info else "", "encoders": info.encoders if info else []}}
    lines = [f"FormMorpheus {config.VERSION}, an animation studio. Movies are .fmo files.",
             f"Library: {data['library']} ({count} movie{'s' if count != 1 else ''}). Exports go to {data['exports']}.",
             "Window: open." if data["window"] else "Window: not open (export_movie and import_file need it).",
             f"Outside agents: {CHOICE_WORDS[access['choice']]}" + ("; you are the window's own agent tab." if a.inapp else "."),
             f"ffmpeg {info.version}: {', '.join(info.encoders) or 'none of the encoders the engine uses'}." if info else "ffmpeg: not found, so ProRes, HEVC and engine H.264 exports are not available."]
    return _ok("\n".join(lines), data)


async def t_list_movies(a: Agent, args: dict) -> dict:
    items = (await asyncio.to_thread(library.list_projects))["items"]
    tags = await asyncio.to_thread(library._tags_read)
    words = str(args.get("query") or "").lower().split()
    stack = str(args.get("stack") or "").strip()
    rows = []
    for e in items:
        if words and not all(w in e["name"].lower() for w in words):
            continue
        if stack and e.get("stack") != stack:
            continue
        rows.append({"name": e["name"], "modified": e["modified"], "size": e["size"], "tags": tags.get(e["name"], []), **({"stack": e["stack"]} if e.get("stack") else {})})
    lines = [f"{r['name']} · {_when(r['modified'])} · {_size(r['size'])}" + (f" · tags {', '.join(r['tags'])}" if r["tags"] else "") + (f" · stack {r['stack']}" if r.get("stack") else "") for r in rows]
    return _ok(f"{len(rows)} movie{'s' if len(rows) != 1 else ''}" + (":\n" + "\n".join(lines) if lines else "."), {"movies": rows})


async def t_list_characters(a: Agent, args: dict) -> dict:
    items = (await asyncio.to_thread(characters.list_characters))["items"]
    words = str(args.get("query") or "").lower().split()
    rows = [{"name": e["name"], "modified": e["modified"], "size": e["size"]} for e in items if not words or all(w in e["name"].lower() for w in words)]
    lines = [f"{r['name']} · {_when(r['modified'])} · {_size(r['size'])}" for r in rows]
    return _ok(f"{len(rows)} character{'s' if len(rows) != 1 else ''}" + (":\n" + "\n".join(lines) if lines else "."), {"characters": rows})


def _track_lines(tracks: list, depth: int = 0) -> list[str]:
    out = []
    for t in tracks:
        out.append(f"{'  ' * depth}{t['name']}{' (hidden)' if t['hidden'] else ''}: {t['content']} item{'s' if t['content'] != 1 else ''}")
        for c in t["items"]:
            out.append(f"{'  ' * depth}  {c['name']} · {c['kind']} · frames {c['start']} to {c['start'] + c['duration']}" + (f" · id {c['id']}" if c.get("id") else "")
                       + "".join(f" · {k} keys at {', '.join(str(x) for x in v[:12])}{' ...' if len(v) > 12 else ''}" for k, v in (c.get("keys") or {}).items()))
            if c.get("tracks"):
                out.extend(_track_lines(c["tracks"], depth + 2))
    return out


async def t_get_movie(a: Agent, args: dict) -> dict:
    path = _movie(args.get("movie"))
    try:
        meta = await asyncio.to_thread(movies.read_meta, path)
    except movies.NotAMovie as exc:
        raise ToolError(str(exc)) from None
    c, f = meta["counts"], meta["file"]
    lines = [f"{meta['name']}: {meta['width']} x {meta['height']}, {meta['fps']:g} fps, {meta['frames']} frames ({meta['seconds']:g} s), playback {meta['playback']}.",
             f"{c['tracks']} track{'s' if c['tracks'] != 1 else ''}, {c['content']} item{'s' if c['content'] != 1 else ''}"
             + (f" ({', '.join(f'{v} {k}' for k, v in c['byKind'].items())})" if c["byKind"] else "") + f", {c['assets']} asset{'s' if c['assets'] != 1 else ''}.",
             f"File: {_size(f['size'])}, changed {_when(f['modified'])}; poster {'yes' if f['poster'] else 'no'}, preview {'yes' if f['preview'] else 'no'}, history {'yes' if f['history'] else 'no'}."]
    return _ok("\n".join(lines + _track_lines(meta["tracks"])), meta)


async def t_get_movie_picture(a: Agent, args: dict) -> dict:
    path = _movie(args.get("movie"))
    which = args.get("which") or "both"
    if which not in ("poster", "preview", "both"):
        raise ToolError("which is poster, preview or both.")
    wanted = ["poster", "preview"] if which == "both" else [which]
    images, found = [], []
    for member in wanted:
        data = await asyncio.to_thread(movies.picture, path, f"{member}.png")
        if data:
            images.append({"type": "image", "data": base64.b64encode(data).decode("ascii"), "mimeType": "image/png"})
            found.append(member)
    if not images:
        return _ok(f"{path.stem} has no {' or '.join(wanted)} picture in its file. The window writes the poster when it saves the movie.", {"pictures": []})
    return _ok(f"{path.stem}: {' and '.join(found)}.", {"pictures": found}, images)


def _create(args: dict) -> dict:
    stem = library.clean_name(str(args.get("name") or args.get("movie") or "Untitled Movie"))
    for _ in range(100):
        dst = library.unique_path(stem)
        data = movies.empty_movie(dst.stem, int(args.get("width") or 1920), int(args.get("height") or 1080), float(args.get("fps") or 24), float(args.get("seconds") or 10))
        tmp = dst.with_name(f".{dst.name}.{uuid.uuid4().hex[:8]}.part")
        try:
            tmp.write_bytes(data)
            library._publish(tmp, dst)
            return library.entry(dst)
        except FileExistsError:
            continue
        finally:
            tmp.unlink(missing_ok=True)
    raise ToolError("No free name for the new movie.")


def _restore(raw) -> dict:
    key = str(raw or "").strip()
    if not key:
        raise ToolError("Give movie: the deleted movie's name, or its id from list_deleted.")
    items = trash.list_trash()["items"]
    hit = next((i for i in items if i["id"] == key), None) or next((i for i in items if i["kind"] == "movie" and i["name"] == key), None)
    if hit is None:
        raise ToolError(f"Nothing named {key} is in Recently Deleted. run_command list_deleted shows what is there.")
    return trash.restore(hit["id"])


def _what(action: str, args: dict) -> str:
    movie = str(args.get("movie") or "").strip()
    return {"create": f"create the empty movie {str(args.get('name') or movie or 'Untitled Movie').strip()}", "rename": f"rename the movie {movie} to {str(args.get('to') or '').strip()}",
            "duplicate": f"duplicate the movie {movie}", "delete": f"delete the movie {movie} (it goes to Recently Deleted)",
            "restore": f"restore {movie} from Recently Deleted"}.get(action, "change the movie library")


async def t_manage_movie(a: Agent, args: dict) -> dict:
    action = str(args.get("action") or "")
    if action not in ("create", "rename", "duplicate", "delete", "restore"):
        raise ToolError("action is create, rename, duplicate, delete or restore.")
    if action in ("rename", "duplicate", "delete"):
        stem = _movie(args.get("movie")).stem
    if action == "rename" and not str(args.get("to") or "").strip():
        raise ToolError("rename needs to, the new name.")
    # the window writes its open movie under the name it has, which would bring the old file back
    if action in ("rename", "delete") and bridge.live() and bridge.open_movie[0].casefold() == stem.casefold():
        raise ToolError(f"Close the movie before {'renaming' if action == 'rename' else 'deleting'} it.")
    refused = await _gate(a, "changes", _what(action, args), "manage_movie", args)
    if refused:
        raise ToolError(refused)
    if action == "create":
        e = await asyncio.to_thread(_create, args)
        return _ok(f"Created the empty movie {e['name']} in the library.", {"movie": e["name"], "size": e["size"], "modified": e["modified"]})
    if action == "rename":
        e = await asyncio.to_thread(library.rename_project, stem, library.RenameBody(to=str(args["to"]).strip()))
        return _ok(f"Renamed {stem} to {e['name']}.", {"movie": e["name"], "was": stem})
    if action == "duplicate":
        e = await asyncio.to_thread(library.duplicate_project, stem)
        return _ok(f"Duplicated {stem} as {e['name']}.", {"movie": e["name"], "from": stem})
    if action == "delete":
        out = await asyncio.to_thread(library.delete_project, stem)
        item = Path(out["kept"]).name
        return _ok(f"Moved {stem} to Recently Deleted (id {item}); restore brings it back.", {"deleted": stem, "id": item})
    out = await asyncio.to_thread(_restore, args.get("movie"))
    name = out["restored"][: -len(config.PROJECT_EXT)] if out["restored"].endswith(config.PROJECT_EXT) else out["restored"]
    where = {"movie": "to the library.", "character": "to Characters."}.get(out["kind"], "to the Exports folder.")
    return _ok(f"Restored {name} {where}", {"restored": name, "kind": out["kind"]})


async def t_export_movie(a: Agent, args: dict) -> dict:
    path = _movie(args.get("movie"))
    fmt = str(args.get("format") or "")
    if fmt not in EXPORT_FORMATS:
        raise ToolError(f"format is one of {', '.join(EXPORT_FORMATS)}.")
    payload = {"movie": path.stem, "format": fmt}
    for key, kind in (("width", int), ("height", int), ("from", int), ("to", int), ("quality", str), ("audio", bool), ("name", str)):
        if args.get(key) is not None:
            payload[key] = kind(args[key])
    if "name" in payload:
        try:
            payload["name"] = exports.clean_name(payload["name"])
        except HTTPException:
            raise ToolError(f"{payload['name']} cannot be a file name.") from None
    stem = payload.get("name") or path.stem
    what = (f"export the movie {path.stem} as {fmt} to a new file named {_shown(stem)} (a number is added when that name is taken; "
            f"no file is replaced) in {_shown_path(str(config.exports_dir()))}")
    out = await _window(a, "export_movie", payload, what, EXPORT_WAIT, args=args)
    try:
        written = exports.export_path(str(out.get("file") or ""))
    except HTTPException:
        raise ToolError("The window reported an export with a file name the Exports folder cannot hold.") from None
    if not written.is_file():
        raise ToolError("The window reported the export as done, but its file is not in the Exports folder.")
    size = written.stat().st_size
    warnings = [str(w) for w in out.get("warnings") or [] if isinstance(w, str)]
    return _ok(f"Exported {path.stem} as {fmt} to {written} ({_size(size)})." + "".join(f"\n{w}" for w in warnings),
               {"path": str(written), "file": written.name, "size": size, "warnings": warnings})


async def t_import_file(a: Agent, args: dict) -> dict:
    # checked exactly as given and resolved once; the window later reads only the file recorded here
    folder = config.library_dir()
    try:
        record = agent_paths.check(agent_paths.exact(args.get("path")), folder)
    except agent_paths.BadPath as exc:
        raise ToolError(f"{exc} The library folder is {folder}.") from None
    src = Path(record.path)
    if src.suffix.lower() not in IMPORTS:
        raise ToolError(f"FormMorpheus does not import {src.suffix or 'files without an extension'} files this way.")
    if record.size > MAX_IMPORT:
        raise ToolError("That file is over 2 GB.")
    movie = _movie(args.get("movie"))
    payload = {"movie": movie.stem, "file": src.name, "size": record.size}
    if args.get("at") is not None:
        payload["at"] = max(0, int(args["at"]))
    if args.get("track"):
        payload["track"] = str(args["track"])[:120]
    out = await _window(a, "import_file", payload, f"import the file {_shown_path(src)} into the movie {movie.stem}", IMPORT_WAIT, record, args=args)
    added = str(out.get("content") or src.name)
    return _ok(f"Imported {src.name} into {movie.stem} as {added}" + (", and the movie was saved." if out.get("saved") else "; the movie is not saved yet."),
               {"movie": movie.stem, "content": added, "kind": out.get("kind"), "saved": bool(out.get("saved"))})


async def t_add_character(a: Agent, args: dict) -> dict:
    stem = _character(args.get("character")).stem
    payload = {"character": stem}
    movie = str(args.get("movie") or "").strip()
    if movie:
        payload["movie"] = _movie(movie).stem
    if args.get("at") is not None:
        payload["at"] = max(0, int(args["at"]))
    where = f"the movie {payload['movie']}" if movie else "the movie open in the window"
    out = await _window(a, "add_character", payload, f"add the character {stem} to {where}", IMPORT_WAIT, args=args)
    added = str(out.get("content") or stem)
    into = str(out.get("movie") or payload.get("movie") or "")
    return _ok(f"Added the character {stem} as {added}" + (f" in {into}" if into else "") + (", and the movie was saved." if out.get("saved") else "; the movie is not saved yet."),
               {"character": stem, "movie": into or None, "content": added, "saved": bool(out.get("saved"))})


VOICE_WORDS = {"builtin": "the built-in voice", "local": "the voice app on this computer", "online": "the online voice"}
ONLINE_TEXT = 2000
MAX_VOICES = 100


def _voice_state(engine: str, listing: bool) -> dict:
    """Whether one engine can speak now and, when listing, its voices. Blocks: the local probe and the online list go out."""
    if engine == "builtin":
        if config.ANDROID:
            return {"engine": engine, "ready": False, "reason": voice_runtime.ANDROID_NOTE}
        st = voice_runtime.status()
        if not st.get("ready"):
            busy = (st.get("job") or {}).get("state") == "running"
            return {"engine": engine, "ready": False, "reason": "The built-in voice is being set up in FormMorpheus right now. Retry when the setup has finished." if busy
                    else "The built-in voice is not set up yet. The person sets it up once in FormMorpheus, in the AI Voice card on its Offline tab."}
        if not listing:
            return {"engine": engine, "ready": True}
        try:
            rows = voice_runtime.voices()
        except voice_runtime.VoiceError as exc:
            return {"engine": engine, "ready": False, "reason": str(exc)}
        return {"engine": engine, "ready": True, "voices": [{"id": v.get("id"), "name": v.get("name"), "language": v.get("language"), "group": v.get("group")} for v in rows]}
    if engine == "local":
        base = str(voice_remote.local_settings().get("base") or "")
        try:
            probe = voice_remote.probe_local(base)
        except voice_remote.VoiceError as exc:
            probe = {"ok": False, "error": str(exc)}
        if not probe.get("ok"):
            why = str(probe.get("error") or "").strip().rstrip(".")
            return {"engine": engine, "ready": False, "base": base, "reason": f"The voice app on this computer at {base or 'no address'} is not ready. {why or 'It did not answer'}. "
                    "The person starts it, or sets its address in the AI Voice card (Offline tab, Voice app on this computer)."}
        found = {"engine": engine, "ready": True, "base": base}
        if not listing:
            return found
        return {**found, "models": [str(m) for m in probe.get("models") or []], "voices": [{"id": v.get("id"), "name": v.get("name")} for v in probe.get("voices") or []]}
    if not voice_remote.online_status().get("hasKey"):
        return {"engine": engine, "ready": False, "reason": "There is no online voice key in FormMorpheus. The person adds their own key in the AI Voice card, on its Online tab."}
    if not listing:
        return {"engine": engine, "ready": True}
    try:
        rows = voice_remote.online_voices()
    except voice_remote.VoiceError as exc:
        return {"engine": engine, "ready": False, "reason": str(exc)}
    return {"engine": engine, "ready": True, "voices": [{"id": v.get("id"), "name": v.get("name")} for v in rows[:MAX_VOICES]], "more": max(0, len(rows) - MAX_VOICES)}


def _voice_lines(s: dict) -> list[str]:
    title = {"builtin": "Built-in voice", "local": "Voice app on this computer" + (f" at {s.get('base')}" if s["ready"] else ""), "online": "Online voice"}[s["engine"]]
    if not s["ready"]:
        return [f"{title}: not ready. {s['reason']}"]
    voices = s.get("voices") or []
    more = f" (the first {MAX_VOICES}; {s['more']} more)" if s.get("more") else ""
    if not voices:
        head = f"{title}: ready; it gives no list of voices, so voice is any name it knows." if s["engine"] == "local" else f"{title}: ready, no voices."
    else:
        head = f"{title}: ready, {len(voices)} voice{'s' if len(voices) != 1 else ''}{more}:"
    lines = [head] + ([f"  models: {', '.join(s['models'])}"] if s.get("models") else [])
    return lines + [f"  {v['id']} · {v['name']}" + (f" · {v['group']}" if v.get("group") else "") for v in voices]


async def t_list_voices(a: Agent, args: dict) -> dict:
    engine = str(args.get("engine") or "").strip()
    if engine and engine not in voice.ENGINES:
        raise ToolError("engine is builtin, local or online.")
    states = [await asyncio.to_thread(_voice_state, e, True) for e in ([engine] if engine else voice.ENGINES)]
    return _ok("\n".join(line for s in states for line in _voice_lines(s)), {"engines": states})


async def t_add_voice(a: Agent, args: dict) -> dict:
    engine = str(args.get("engine") or "builtin").strip()
    if engine not in voice.ENGINES:
        raise ToolError("engine is builtin, local or online.")
    words = str(args.get("text") or "").strip()
    if not words:
        raise ToolError("Give text, the words the voice speaks.")
    limit = ONLINE_TEXT if engine == "online" else voice.MAX_TEXT
    if len(words) > limit:
        raise ToolError(f"text is at most {limit} characters" + (" for the online voice." if engine == "online" else "."))
    payload = {"text": words, "engine": engine}
    for key in ("voice", "language", "model"):
        if args.get(key) is not None:
            if not isinstance(args[key], str):
                raise ToolError(f"{key} is a name, as list_voices gives it.")
            if args[key].strip():
                payload[key] = args[key].strip()[:120]
    if args.get("speed") is not None:
        try:
            speed = float(args["speed"])
        except (TypeError, ValueError):
            speed = 0.0
        if not 0.5 <= speed <= 2:
            raise ToolError("speed is a number from 0.5 to 2 (1 is the voice's own pace).")
        payload["speed"] = speed
    movie = str(args.get("movie") or "").strip()
    if movie:
        payload["movie"] = _movie(movie).stem
    if args.get("at") is not None:
        payload["at"] = max(0, int(args["at"]))
    state = await asyncio.to_thread(_voice_state, engine, False)
    if not state["ready"]:
        raise ToolError(f"Nothing was added. {state['reason']}")
    flat = " ".join(words.split())
    said = flat if len(flat) <= 60 else flat[:57].rstrip() + "..."
    where = f"the movie {payload['movie']}" if movie else "the movie open in the window"
    out = await _window(a, "add_voice", payload, f'speak "{said}" with {VOICE_WORDS[engine]} and add the sound to {where}', VOICE_WAIT, args=args)
    name = str(out.get("content") or "")
    try:
        seconds = round(float(out.get("seconds") or 0), 2)
    except (TypeError, ValueError):
        seconds = 0.0
    into = str(out.get("movie") or payload.get("movie") or "")
    return _ok(f"Added the spoken sound {name} ({seconds:.1f} s)" + (f" to {into}" if into else "") + (", and the movie was saved." if out.get("saved") else "; the movie is not saved yet."),
               {"sound": name, "seconds": seconds, "movie": into or None, "engine": engine, "saved": bool(out.get("saved"))})


def _seconds(v) -> float | None:
    # abs() < 1e9 also turns away NaN and the infinities json.loads lets through.
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) and abs(v) < 1e9 else None


async def t_list_subtitles(a: Agent, args: dict) -> dict:
    path = _movie(args.get("movie"))
    try:
        found = await asyncio.to_thread(movies.read_subtitles, path)
    except movies.NotAMovie as exc:
        raise ToolError(str(exc)) from None
    subs, fps = found["subtitles"], found["fps"]
    if subs is None:
        return _ok(f"{path.stem} has no subtitles.", {"movie": path.stem, "subtitles": None})
    st, cues = subs["style"], subs["cues"]
    rows = [{**c, "startSeconds": round(c["start"] / fps, 3), "endSeconds": round(c["end"] / fps, 3)} for c in cues[:LISTED_SUBTITLES]]
    more = max(0, len(cues) - LISTED_SUBTITLES)
    lines = [f"{path.stem}: {len(cues)} subtitle line{'s' if len(cues) != 1 else ''}; the video {'shows' if subs['show'] else 'does not show'} them.",
             f"Look: font {st['font']}, size {st['size']:g} percent of the height, {st['position']}, color {st['color']}, band {'on' if st['band'] else 'off'}."]
    lines += [f"{r['id']} · {r['startSeconds']:.3f} s to {r['endSeconds']:.3f} s (frames {r['start']} to {r['end']}) · {r['text']}" for r in rows]
    if more:
        lines.append(f"The first {LISTED_SUBTITLES} lines are shown; {more} more.")
    return _ok("\n".join(lines), {"movie": path.stem, "fps": fps, "show": subs["show"], "style": st, "count": len(cues), "lines": rows, "more": more})


def _subtitle_style(raw) -> dict:
    if not isinstance(raw, dict):
        raise ToolError("style is an object with any of font, size, position, color and band.")
    out = {}
    if raw.get("font") is not None:
        if not isinstance(raw["font"], str) or not raw["font"].strip() or len(raw["font"].strip()) > 120:
            raise ToolError("style.font is a font family's name, as list_fonts or the Text card gives it.")
        out["font"] = raw["font"].strip()
    if raw.get("size") is not None:
        size = _seconds(raw["size"])
        if size is None or not 2 <= size <= 15:
            raise ToolError("style.size is a number from 2 to 15, a percent of the movie's height.")
        out["size"] = size
    if raw.get("position") is not None:
        if raw["position"] not in ("top", "middle", "bottom"):
            raise ToolError("style.position is top, middle or bottom.")
        out["position"] = raw["position"]
    if raw.get("color") is not None:
        color = raw["color"]
        if not isinstance(color, str) or len(color) != 7 or color[0] != "#" or any(ch not in "0123456789abcdefABCDEF" for ch in color[1:]):
            raise ToolError("style.color is a color as #rrggbb.")
        out["color"] = color.lower()
    if raw.get("band") is not None:
        if not isinstance(raw["band"], bool):
            raise ToolError("style.band is true or false.")
        out["band"] = raw["band"]
    if not out:
        raise ToolError("style gives at least one of font, size, position, color or band.")
    return out


def _subtitle_lines(raw) -> list[dict]:
    if not isinstance(raw, list):
        raise ToolError("lines is a list of {start, end, text}, start and end in seconds.")
    if len(raw) > MAX_SUBTITLE_LINES:
        raise ToolError(f"lines holds at most {MAX_SUBTITLE_LINES} lines.")
    out = []
    for i, line in enumerate(raw, 1):
        if not isinstance(line, dict):
            raise ToolError(f"Line {i} is not an object with start, end and text.")
        start, end = _seconds(line.get("start")), _seconds(line.get("end"))
        if start is None or end is None or not end > start >= 0:
            raise ToolError(f"Line {i}: start and end are numbers of seconds, start at 0 or later and end after start.")
        words = line.get("text")
        if not isinstance(words, str) or not words.strip():
            raise ToolError(f"Line {i} has no text.")
        if len(words) > MAX_SUBTITLE_TEXT:
            raise ToolError(f"Line {i}: text is at most {MAX_SUBTITLE_TEXT} characters.")
        out.append({"start": round(start, 3), "end": round(end, 3), "text": words.strip()})
    return out


async def t_set_subtitles(a: Agent, args: dict) -> dict:
    if not any(args.get(k) is not None for k in ("lines", "srt", "show", "from_voices", "style")):
        raise ToolError("Give at least one of lines, srt, show, from_voices or style.")
    if args.get("lines") is not None and args.get("srt") is not None:
        raise ToolError("Give lines or srt, not both.")
    mode = args.get("mode") if args.get("mode") is not None else "replace"
    if mode not in ("replace", "add"):
        raise ToolError("mode is replace or add.")
    payload: dict = {"mode": mode}
    doing = []
    if args.get("lines") is not None:
        payload["lines"] = _subtitle_lines(args["lines"])
        n = len(payload["lines"])
        doing.append(f"{'put' if mode == 'replace' else 'add'} {n} line{'s' if n != 1 else ''}" + (" in place of its lines" if mode == "replace" else ""))
    if args.get("srt") is not None:
        if not isinstance(args["srt"], str) or not args["srt"].strip() or len(args["srt"]) > MAX_SRT:
            raise ToolError(f"srt is the text of a .srt or .vtt file, at most {MAX_SRT} characters.")
        payload["srt"] = args["srt"]
        doing.append("put the lines of a subtitle file in place of its lines" if mode == "replace" else "add the lines of a subtitle file")
    for key in ("show", "from_voices"):
        if args.get(key) is not None:
            if not isinstance(args[key], bool):
                raise ToolError(f"{key} is true or false.")
            payload[key] = args[key]
    if payload.get("from_voices"):
        doing.insert(0, "make lines from its AI voices")
    if args.get("style") is not None:
        payload["style"] = _subtitle_style(args["style"])
        doing.append("set their look")
    if "show" in payload:
        doing.append("show them in the video" if payload["show"] else "hide them in the video")
    if not doing:
        raise ToolError("Give at least one of lines, srt, show, from_voices or style.")
    movie = str(args.get("movie") or "").strip()
    if movie:
        payload["movie"] = _movie(movie).stem
    where = f"the movie {payload['movie']}" if movie else "the movie open in the window"
    out = await _window(a, "set_subtitles", payload, f"change the subtitles of {where}: {', '.join(doing)}", SUBTITLE_WAIT, args=args)
    try:
        count = max(0, int(out.get("lines") or 0))
    except (TypeError, ValueError):
        count = 0
    shown = bool(out.get("show"))
    into = str(out.get("movie") or payload.get("movie") or "")
    return _ok((into or "The movie") + f" now has {count} subtitle line{'s' if count != 1 else ''}, {'shown' if shown else 'not shown'} in the video"
               + (", and the movie was saved." if out.get("saved") else "; the movie is not saved yet."),
               {"movie": into or None, "lines": count, "show": shown, "saved": bool(out.get("saved"))})


async def _comfy(fn, *a):
    try:
        return await asyncio.to_thread(fn, *a)
    except comfy_bridge.ComfyError as exc:
        raise ToolError(str(exc))


def _device_name(raw) -> str:
    if isinstance(raw, dict):
        return str(raw.get("name") or "").strip()
    return str(raw or "").strip()


def _missing(ready: dict) -> list[str]:
    out = []
    for p in ready.get("packs") or []:
        if isinstance(p, dict) and not p.get("present"):
            out.append(f"node pack {p.get('name')}")
    for n in ready.get("nodes") or []:
        if isinstance(n, dict) and not n.get("present"):
            out.append(f"node {n.get('class')}")
    for m in ready.get("models") or []:
        if isinstance(m, dict) and not m.get("present"):
            out.append(f"model {m.get('file')}" + (f" (put it in {m['place']})" if m.get("place") else f" (folder {m.get('folder')})" if m.get("folder") else ""))
    return out[:12]


async def t_comfy_status(a: Agent, args: dict) -> dict:
    url = comfy_bridge.current_url()
    hs = await _comfy(comfy_bridge.handshake, url)
    has_key = comfy_bridge._key() is not None
    if not hs.get("installed"):
        words = f"Comfy at {url}: " + str(hs.get("message") or "not available.")
    elif not hs.get("supported"):
        words = f"Comfy at {url}: " + str(hs.get("message") or "too old for this pack.")
    else:
        words = f"Comfy at {url} is ready: the generation pack is installed" + (f", memory profile {hs.get('memory_profile')}" if hs.get("memory_profile") else "") + (f", device {_device_name(hs.get('device'))}" if _device_name(hs.get("device")) else "") + "."
    return _ok(words, {"url": url, "reachable": bool(hs.get("reachable")), "installed": bool(hs.get("installed")), "supported": bool(hs.get("supported")),
                       "memoryProfile": hs.get("memory_profile"), "device": _device_name(hs.get("device")) or None, "hasKey": has_key, "message": hs.get("message")})


async def t_comfy_workflows(a: Agent, args: dict) -> dict:
    found = await _comfy(comfy_bridge.workflows)
    rows = []
    lines = []
    for w in found.get("workflows") or []:
        slots = [{k: s.get(k) for k in ("name", "type", "required", "default", "min", "max", "choices") if s.get(k) is not None} for s in w.get("slots") or [] if isinstance(s, dict)]
        lacks = [] if w.get("ready") else _missing(w.get("readiness") if isinstance(w.get("readiness"), dict) else {})
        rows.append({"id": w.get("id"), "title": w.get("title"), "description": w.get("description"), "ready": bool(w.get("ready")), "missing": lacks, "slots": slots})
        lines.append(f"{w.get('id')} · {w.get('title') or ''} · {'ready' if w.get('ready') else 'not ready' + (' (missing: ' + '; '.join(lacks) + ')' if lacks else '')} · slots: " + (", ".join(f"{s['name']} ({s['type']})" for s in slots) or "none"))
    if not rows:
        return _ok("The Comfy server offers no workflows.", {"workflows": []})
    return _ok(f"{len(rows)} workflow{'s' if len(rows) != 1 else ''}:\n" + "\n".join(lines), {"workflows": rows, "memoryProfile": found.get("memory_profile")})


async def t_comfy_job(a: Agent, args: dict) -> dict:
    jid = str(args.get("job") or "").strip()
    if not jid:
        raise ToolError("Give job, a job id.")
    out = await _comfy(comfy_bridge.job_status, jid)
    job = out["job"]
    files = comfy_bridge.result_files(job) if job.get("state") == "done" else []
    state = str(job.get("state") or "unknown")
    words = f"Job {jid} is {state}."
    prog = job.get("progress")
    if state == "running" and isinstance(prog, dict) and prog.get("max"):
        words += f" Step {prog.get('value')} of {prog.get('max')}."
    if state == "done":
        words += f" {len(files)} result file{'s' if len(files) != 1 else ''}."
    if state == "failed" and job.get("error"):
        words += f" {job['error'] if isinstance(job['error'], str) else (job['error'].get('message') or '')}".rstrip()
    return _ok(words, {"job": {"id": jid, "state": state, "progress": prog if isinstance(prog, dict) else None},
                       "files": [{"name": f.get("name"), "kind": f.get("kind"), "bytes": f.get("bytes")} for f in files]})


async def t_comfy_generate(a: Agent, args: dict) -> dict:
    mode = str(args.get("mode") or "").strip()
    if mode not in COMFY_MODES:
        raise ToolError("mode is one of " + ", ".join(COMFY_MODES) + ".")
    payload: dict = {"mode": mode}
    if args.get("prompt") is not None:
        if not isinstance(args["prompt"], str):
            raise ToolError("prompt is text.")
        payload["prompt"] = args["prompt"].strip()[:4000]
    if args.get("seed") is not None:
        try:
            seed = int(args["seed"])
        except (TypeError, ValueError):
            seed = -1
        if not 0 <= seed <= 2147483647:
            raise ToolError("seed is a whole number from 0 to 2147483647.")
        payload["seed"] = seed
    if args.get("slots") is not None:
        if not isinstance(args["slots"], dict) or len(args["slots"]) > 64 or any(not isinstance(k, str) or len(k) > 64 for k in args["slots"]):
            raise ToolError("slots is an object of plain values by slot name, as comfy_workflows lists them.")
        payload["slots"] = args["slots"]
    movie = str(args.get("movie") or "").strip()
    if movie:
        payload["movie"] = _movie(movie).stem
    hs = await _comfy(comfy_bridge.handshake)
    if not hs.get("installed") or not hs.get("supported"):
        raise ToolError("Nothing was generated. " + str(hs.get("message") or "The Comfy server is not ready."))
    where = f"the movie {payload['movie']}" if movie else "the movie open in the window"
    out = await _window(a, "comfy_generate", payload, f"send the selected blocks to the Comfy server at {comfy_bridge.current_url()} ({mode}) and add the results to {where}",
                        COMFY_WAIT, args=args)
    try:
        blocks = int(out.get("blocks") or 0)
    except (TypeError, ValueError):
        blocks = 0
    into = str(out.get("movie") or payload.get("movie") or "")
    note = str(out.get("text") or "")
    return _ok(f"Made {blocks} block{'s' if blocks != 1 else ''} with Comfy ({mode})" + (f" in {into}" if into else "") + (", and the movie was saved." if out.get("saved") else "; the movie is not saved yet.") + (f" {note}" if note else ""),
               {"mode": mode, "blocks": blocks, "movie": into or None, "saved": bool(out.get("saved")), "text": note or None})


TRANSFORM_KEYS = {"x": (-20000, 20000, "px"), "y": (-20000, 20000, "px"), "scale_x": (-2000, 2000, "%"), "scale_y": (-2000, 2000, "%"),
                  "skew_x": (-85, 85, " degrees"), "skew_y": (-85, 85, " degrees"), "rotation": (-3600, 3600, " degrees")}


async def t_transform_content(a: Agent, args: dict) -> dict:
    content = str(args.get("content") or "").strip()
    if not content or len(content) > 200:
        raise ToolError("content is a content's id from get_movie, or a name only one content has.")
    payload: dict = {"content": content}
    doing = []
    for key, (lo, hi, unit) in TRANSFORM_KEYS.items():
        v = args.get(key)
        if v is None:
            continue
        if not lo <= v <= hi:
            raise ToolError(f"{key} is from {lo} to {hi}.")
        if key in ("scale_x", "scale_y") and v == 0:
            raise ToolError(f"{key} of 0 would hide the content; use a value above or below 0.")
        payload[key] = v
        doing.append(f"{key} {v:g}{unit}")
    if not doing:
        raise ToolError("Give at least one of x, y, scale_x, scale_y, skew_x, skew_y or rotation.")
    mode = args.get("mode") if args.get("mode") is not None else "auto"
    payload["mode"] = mode
    if args.get("frame") is not None:
        if args["frame"] < 0:
            raise ToolError("frame is a movie frame, 0 or more.")
        payload["frame"] = int(args["frame"])
    movie = str(args.get("movie") or "").strip()
    if movie:
        payload["movie"] = _movie(movie).stem
    where = f"the movie {payload['movie']}" if movie else "the movie open in the window"
    at = f" at frame {payload['frame']}" if "frame" in payload else " at the playhead"
    how = {"key": " as Move keys", "base": " without keys", "auto": ""}[mode]
    out = await _window(a, "transform_content", payload, f"set {', '.join(doing)} on {content} in {where}{at}{how}", IMPORT_WAIT, args=args)
    vals = out.get("values") if isinstance(out.get("values"), dict) else {}
    shown = ", ".join(f"{k} {vals[k]:g}" for k in ("x", "y", "scale_x", "scale_y", "skew_x", "skew_y", "rotation") if isinstance(vals.get(k), (int, float)))
    used = "as Move keys" if out.get("mode") == "key" else "on its transform"
    note = " It has Move keys, which still drive it; use mode key to change what it shows at that frame." if out.get("mode") == "base" and out.get("keyed") else ""
    into = str(out.get("movie") or payload.get("movie") or "")
    return _ok(f"Set {str(out.get('content') or content)} {used} at frame {out.get('frame')}" + (f" in {into}" if into else "") + (f": now {shown}." if shown else ".")
               + note + (" The movie was saved." if out.get("saved") else " The movie is not saved yet."),
               {"content": out.get("content"), "id": out.get("id"), "frame": out.get("frame"), "mode": out.get("mode"), "values": vals,
                "movie": into or None, "saved": bool(out.get("saved"))})


async def t_retime_keys(a: Agent, args: dict) -> dict:
    content = str(args.get("content") or "").strip()
    if not content or len(content) > 200:
        raise ToolError("content is a content's id from get_movie, or a name only one content has.")
    payload: dict = {"content": content, "keep": args.get("keep") or "start"}
    if args.get("percent") is not None and args.get("length") is not None:
        raise ToolError("Give percent or length, not both.")
    if args.get("percent") is not None:
        if not 0 < args["percent"] <= 10000:
            raise ToolError("percent is above 0 and at most 10000.")
        payload["percent"] = args["percent"]
        doing = f"to {args['percent']:g}% of their time"
    elif args.get("length") is not None:
        if args["length"] < 2:
            raise ToolError("length is 2 frames or more: the first and last key both count.")
        payload["length"] = int(args["length"])
        doing = f"to span {payload['length']} frames"
    else:
        raise ToolError("Give percent (200 doubles the time between the first and last key) or length (the new span in frames).")
    for k in ("from", "to"):
        if args.get(k) is not None:
            payload[k] = int(args[k])
    if "from" in payload and "to" in payload and payload["from"] > payload["to"]:
        raise ToolError("from is at or before to.")
    lane = str(args.get("lane") or "").strip()
    if lane:
        payload["lane"] = lane
    movie = str(args.get("movie") or "").strip()
    if movie:
        payload["movie"] = _movie(movie).stem
    where = f"the movie {payload['movie']}" if movie else "the movie open in the window"
    which = (f"the {lane} keys" if lane else "the keys") + (f" from frame {payload['from']}" if "from" in payload else "") + (f" to frame {payload['to']}" if "to" in payload else "")
    out = await _window(a, "retime_keys", payload, f"retime {which} of {content} in {where} {doing}, keeping the {payload['keep']} key", IMPORT_WAIT, args=args)
    into = str(out.get("movie") or payload.get("movie") or "")
    was, now = out.get("was") or [], out.get("now") or []
    span = f": they ran from frame {was[0]} to {was[1]} and now run from {now[0]} to {now[1]}" if len(was) == 2 and len(now) == 2 else ""
    return _ok(f"Retimed {out.get('keys')} key{'s' if out.get('keys') != 1 else ''} of {str(out.get('content') or content)}" + (f" in {into}" if into else "") + span + "."
               + (" The movie was saved." if out.get("saved") else " The movie is not saved yet."),
               {"content": out.get("content"), "id": out.get("id"), "keys": out.get("keys"), "was": was, "now": now, "movie": into or None, "saved": bool(out.get("saved"))})


async def t_list_commands(a: Agent, args: dict) -> dict:
    cid = str(args.get("id") or "").strip()
    if cid:
        if cid not in CMDS:
            raise ToolError(f"No command has the id {cid}. list_commands without id lists them.")
        return _ok(json.dumps(CMDS[cid], ensure_ascii=False), CMDS[cid])
    lines = [f"{c['id']} · {c['kind']} · {c['description']}" for c in COMMANDS]
    return _ok(f"{len(COMMANDS)} commands (run_command {{id, params}} runs one):\n" + "\n".join(lines), {"commands": [{"id": c["id"], "kind": c["kind"]} for c in COMMANDS]})


def _set_stack(stem: str, stack: str) -> dict:
    stack = stack.strip()
    with library._lock:
        current = library.find_movie(stem)
        here = current.parent.name if current is not None and current.parent != config.library_dir() else ""
        if stack == here:
            return {"movie": stem, "stack": stack or None}
        if not stack:
            others = [p.stem for p in current.parent.glob(f"*{config.PROJECT_EXT}") if p.stem != stem]
            library.update_stack(here, library.StackBody(items=others))
            return {"movie": stem, "stack": None}
        found = {s["id"]: s for s in library.list_stacks()["stacks"]}
        if stack in found:
            library.update_stack(stack, library.StackBody(items=[*found[stack]["items"], stem]))
            return {"movie": stem, "stack": stack}
        return {"movie": stem, "stack": library.create_stack(library.StackBody(name=stack, items=[stem]))["id"]}


async def _run(cid: str, params: dict) -> dict:
    if cid == "list_deleted":
        items = (await asyncio.to_thread(trash.list_trash))["items"]
        rows = [{k: i[k] for k in ("id", "name", "kind", "deleted", "daysLeft", "size")} for i in items]
        return _ok(f"{len(rows)} item{'s' if len(rows) != 1 else ''} in Recently Deleted" + (":\n" + "\n".join(f"{r['id']} · {r['name']} · {r['kind']} · deleted {_when(r['deleted'])} · {r['daysLeft']} days left" for r in rows) if rows else "."), {"items": rows})
    if cid == "list_exports":
        items = (await asyncio.to_thread(exports.list_exports))["items"]
        rows = [{k: i[k] for k in ("name", "kind", "size", "modified")} for i in items]
        return _ok(f"{len(rows)} file{'s' if len(rows) != 1 else ''} in Exports" + (":\n" + "\n".join(f"{r['name']} · {r['kind']} · {_size(r['size'])} · {_when(r['modified'])}" for r in rows) if rows else "."), {"exports": rows})
    if cid == "list_stacks":
        stacks = (await asyncio.to_thread(library.list_stacks))["stacks"]
        rows = [{"name": s["name"], "movies": s["items"]} for s in stacks]
        return _ok(f"{len(rows)} stack{'s' if len(rows) != 1 else ''}" + (":\n" + "\n".join(f"{r['name']}: {', '.join(r['movies'])}" for r in rows) if rows else "."), {"stacks": rows})
    if cid == "export_capabilities":
        caps = await asyncio.to_thread(jobs.capabilities)
        caps = {k: v for k, v in caps.items() if k != "path"}
        lines = [f"{t}: {'yes, ' + v['encoder'] if v['available'] else 'no, ' + v['reason']}" for t, v in caps["targets"].items()]
        return _ok(("ffmpeg " + caps["version"] if caps["ffmpeg"] else "No ffmpeg") + ":\n" + "\n".join(lines), caps)
    if cid == "list_fonts":
        found = await asyncio.to_thread(fonts.list_fonts)
        rows = [{"file": i.get("file"), "family": i.get("family")} for i in found.get("items", [])]
        return _ok(f"{len(rows)} font{'s' if len(rows) != 1 else ''}" + (":\n" + "\n".join(f"{r['file']} · {r['family']}" for r in rows) if rows else "."), {"fonts": rows})
    if cid == "set_tags":
        stem = _movie(params.get("movie")).stem
        tags = params.get("tags")
        if not isinstance(tags, list) or not all(isinstance(t, str) for t in tags):
            raise ToolError("tags is a list of words.")
        out = await asyncio.to_thread(library.set_tags, stem, library.TagsBody(tags=tags))
        return _ok(f"{stem} has the tags {', '.join(out['tags'])}." if out["tags"] else f"{stem} has no tags now.", {"movie": stem, "tags": out["tags"]})
    if cid == "set_stack":
        stem = _movie(params.get("movie")).stem
        if not isinstance(params.get("stack"), str):
            raise ToolError("stack is a stack's name, or empty to take the movie out of its stack.")
        out = await asyncio.to_thread(_set_stack, stem, params["stack"])
        return _ok(f"{stem} is in the stack {out['stack']}." if out["stack"] else f"{stem} is in no stack now.", out)
    raise ToolError(f"No command has the id {cid}.")


async def t_run_command(a: Agent, args: dict) -> dict:
    cid = str(args.get("id") or "").strip()
    if cid not in CMDS:
        raise ToolError(f"No command has the id {cid or '(none)'}. list_commands lists them.")
    params = args.get("params") if isinstance(args.get("params"), dict) else {}
    spec = CMDS[cid]["params"]
    unknown = sorted(k for k in params if k not in spec["properties"])
    if unknown:
        raise ToolError(f"The command {cid} does not take {', '.join(unknown)}. It takes: {', '.join(spec['properties']) or 'no params'}.")
    refused = await _gate(a, CMDS[cid]["kind"], f"run the command {cid}" + (f" on the movie {params.get('movie')}" if params.get("movie") else ""), "run_command", args)
    if refused:
        raise ToolError(refused)
    return await _run(cid, params)


HANDLERS = {name[2:]: fn for name, fn in globals().items() if name.startswith("t_") and callable(fn)}


_JSON_TYPES = {"string": str, "integer": int, "number": (int, float), "boolean": bool, "array": list, "object": dict}


def _type_ok(value, wanted) -> bool:
    for t in wanted if isinstance(wanted, list) else [wanted]:
        if t in ("integer", "number") and isinstance(value, bool):
            continue
        if isinstance(value, _JSON_TYPES.get(t, object)):
            return True
    return False


def _bad_args(name: str, args: dict) -> str | None:
    """Before anyone is asked: an unknown argument, a missing one, a wrong JSON type or a value outside the list."""
    schema = NAMES[name]["inputSchema"]
    props, required = schema["properties"], schema.get("required") or []
    takes = ", ".join(props) or "no arguments"
    unknown = sorted(k for k in args if k not in props)
    if unknown:
        return f"{name} does not take {', '.join(unknown)}. It takes: {takes}."
    missing = [k for k in required if args.get(k) is None]
    if missing:
        return f"{name} needs {', '.join(missing)}. It takes: {takes}."
    for key, value in args.items():
        spec = props[key]
        if "type" in spec and not _type_ok(value, spec["type"]):
            wanted = spec["type"] if isinstance(spec["type"], list) else [spec["type"]]
            return f"{name}: {key} must be {' or '.join(wanted)}."
        if "enum" in spec and value not in spec["enum"]:
            return f"{name}: {key} is one of {', '.join(str(x) for x in spec['enum'])}."
    return None


async def call_tool(a: Agent, name: str, args: dict) -> dict:
    if agent_access.choice() == "blocked":
        return _fail(BLOCKED)
    bad = _bad_args(name, args)
    if bad:
        return _fail(bad)
    try:
        return await HANDLERS[name](a, args)
    except ToolError as exc:
        return _fail(str(exc))
    except HTTPException as exc:
        return _fail(str(exc.detail))
    except (ValueError, TypeError, KeyError) as exc:
        return _fail(f"{name}: the arguments were not understood ({type(exc).__name__}).")
    except Exception as exc:
        return _fail(f"{name} failed: {type(exc).__name__}.")


def _agent(request: Request, params: dict) -> Agent:
    """Only the guard's verdict makes a caller an agent tab; a client's own name is a label for the question, nothing more."""
    token = request.headers.get(claude_code.INAPP_HEADER, "")
    if request.scope.get(window_key.CALLER) == "tab" and claude_code.is_inapp(token):
        return Agent(claude_code.inapp_name(token), True)
    info = (params.get("_meta") or {}).get("io.modelcontextprotocol/clientInfo") or {}
    name = info.get("name") if isinstance(info, dict) else None
    return Agent(str(name or SESSIONS.get(request.headers.get("mcp-session-id") or "") or "")[:80], False)


async def _until_gone(request: Request, task: asyncio.Future) -> bool:
    while not task.done():
        await asyncio.wait({task}, timeout=0.5)
        if not task.done() and await request.is_disconnected():
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
            return True
    return False


def _json(body: dict, status: int = 200, headers: dict | None = None) -> Response:
    return Response(content=json.dumps(body, ensure_ascii=False), media_type="application/json", status_code=status, headers=headers or {})


@router.post("/mcp")
async def mcp(request: Request) -> Response:
    if int(request.headers.get("content-length") or 0) > MAX_BODY:
        return _json(_err(None, -32600, "The request is too large."), 413)
    body = await request.body()
    try:
        msg = json.loads(body) if len(body) <= MAX_BODY else None
    except ValueError:
        return _json(_err(None, -32700, "Parse error"), 400)
    if isinstance(msg, list):
        return _json(_err(None, -32600, "Batches are not supported"), 400)
    if not isinstance(msg, dict):
        return _json(_err(None, -32600, "Invalid request"), 400)
    req_id, method, params = msg.get("id"), msg.get("method"), msg.get("params") or {}
    if req_id is None:
        return Response(status_code=202)
    if not isinstance(params, dict) or not isinstance(params.get("_meta") or {}, dict):
        return _json(_err(req_id, -32602, "params and params._meta must be objects"), 400)
    meta = params.get("_meta") or {}
    version = meta.get("io.modelcontextprotocol/protocolVersion") or request.headers.get("mcp-protocol-version") or "2025-11-25"
    modern = version == "2026-07-28"
    headers = {}
    if method == "initialize":
        asked = params.get("protocolVersion")
        sid = uuid.uuid4().hex
        while len(SESSIONS) > 500:
            SESSIONS.pop(next(iter(SESSIONS)))
        SESSIONS[sid] = str((params.get("clientInfo") or {}).get("name") or "")[:80]
        headers["Mcp-Session-Id"] = sid
        out = _res(req_id, {"protocolVersion": asked if asked in VERSIONS + LEGACY else VERSIONS[1], "capabilities": CAPS, "serverInfo": SERVER, "instructions": INSTRUCTIONS}, False)
    elif version not in VERSIONS + LEGACY:
        out = _err(req_id, -32602, f"Unsupported protocol version {version}; supported: {', '.join(VERSIONS)}")
    elif method == "server/discover":
        out = _res(req_id, {"supportedVersions": VERSIONS, "capabilities": CAPS, "_meta": {"io.modelcontextprotocol/serverInfo": SERVER}, "instructions": INSTRUCTIONS, **LIST_CACHE}, True)
    elif method == "ping":
        out = _res(req_id, {}, modern)
    elif method == "tools/list":
        out = _res(req_id, {"tools": LISTED, **(LIST_CACHE if modern else {})}, modern)
    elif method == "tools/call":
        name, args = params.get("name"), params.get("arguments") or {}
        if name not in NAMES or not isinstance(args, dict):
            out = _err(req_id, -32602, f"No tool named {name}: tools/list gives the names.")
        else:
            task = asyncio.ensure_future(call_tool(_agent(request, params), name, {k: v for k, v in args.items() if v is not None}))
            if await _until_gone(request, task):
                return Response(status_code=499)
            out = _res(req_id, task.result(), modern)
    else:
        out = _err(req_id, -32601, f"Method not found: {method}")
    return _json(out, headers=headers)


@router.get("/mcp")
def mcp_get() -> Response:
    return Response(status_code=405, headers={"Allow": "POST, DELETE"})


@router.delete("/mcp")
def mcp_delete(request: Request) -> Response:
    SESSIONS.pop(request.headers.get("mcp-session-id") or "", None)
    return Response(status_code=204)


def _res(req_id, result: dict, modern: bool) -> dict:
    return {"jsonrpc": "2.0", "id": req_id, "result": {**result, **({"resultType": "complete"} if modern else {})}}


def _err(req_id, code: int, message: str) -> dict:
    return {"jsonrpc": "2.0", "id": req_id, "error": {"code": code, "message": message}}


@router.get("/api/mcp/bridge/next")
async def bridge_next(request: Request) -> Response:
    window_key.require(request)
    item = await bridge.next_item(request.is_disconnected)
    return Response(status_code=204) if item is None else _json(item)


@router.post("/api/mcp/bridge/open")
async def bridge_open(request: Request) -> dict:
    window_key.require(request)
    try:
        body = await request.json()
    except ValueError:
        body = None
    name = body.get("movie") if isinstance(body, dict) else None
    bridge.open_movie[0] = name if isinstance(name, str) else ""
    return {"ok": True}


@router.post("/api/mcp/bridge/result")
async def bridge_result(request: Request) -> dict:
    window_key.require(request)
    try:
        body = await request.json()
    except ValueError:
        raise HTTPException(400, "Send {id, result} as JSON.") from None
    if not isinstance(body, dict) or not bridge.result(str(body.get("id") or ""), body.get("result")):
        raise HTTPException(404, "That request is no longer waiting.")
    return {"ok": True}


@router.get("/api/mcp/bridge/file/{rid}")
def bridge_file(rid: str, request: Request) -> StreamingResponse:
    window_key.require(request)
    record = bridge.file_for(rid)
    if not isinstance(record, agent_paths.Checked):
        raise HTTPException(404, "No file waits for that request.")
    try:
        fd = agent_paths.open_checked(record, config.library_dir())
    except OSError:
        raise HTTPException(404, "No file waits for that request.") from None
    size = os.fstat(fd).st_size

    def chunks():
        left = size
        with os.fdopen(fd, "rb") as handle:
            while left > 0 and (block := handle.read(min(left, 1024 * 1024))):
                left -= len(block)
                yield block

    name = Path(record.path).name
    return StreamingResponse(chunks(), media_type="application/octet-stream",
                             headers={"Cache-Control": "no-store", "Content-Length": str(size),
                                      "Content-Disposition": f"attachment; filename*=UTF-8''{quote(name)}"})
