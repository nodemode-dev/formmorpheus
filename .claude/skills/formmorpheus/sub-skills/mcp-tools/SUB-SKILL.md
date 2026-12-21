---
name: mcp-tools
description: "Driving FormMorpheus as an agent through its MCP server: connecting over HTTP or stdio, the tool classes (reads, changes the library, asks first), consent in the window, and what to do with each refusal. Use when an agent should list, read, create, rename, duplicate, delete, restore, export or import movies, list saved characters or add one to a movie, move, scale, skew or turn one content (transform_content), stretch its keys in time (retime_keys), or when changing backend/app/routers/mcp.py."
---

# The MCP tools

## Connecting

- HTTP: `http://127.0.0.1:9494/mcp` when started with `./formmorpheus`; the desktop app's engine prefers port 9496. Streamable HTTP in stateless JSON mode; protocol revisions are `VERSIONS` in `backend/app/routers/mcp.py`. A 2026-07-28 client sends the revision in `params._meta["io.modelcontextprotocol/protocolVersion"]` (or the `MCP-Protocol-Version` header) and may start with `server/discover`; a 2025-11-25 client starts with `initialize`.
- The command is `run mcp` everywhere (`mcp` and `--mcp` do the same); `run mcp --check` prints one JSON line with the app, version, number of tools and transports, and exits 0 when the server answers.
- stdio: `./formmorpheus run mcp` (`formmorpheus.bat run mcp` on Windows) runs `setup/mcp_stdio.py`, which forwards each line to the running engine and starts this copy's engine when none answers.
- stdio in the installed app: `formmorpheus-engine run mcp` (the engine program inside the app) asks the running app. With no app open it still answers `initialize` and the tool list by itself, and a tool call opens the app beside it.
- On Android the engine publishes its address and `/mcp` to other Form apps signed with the same key (`EngineProvider.kt`); the Termux agents reach it through those apps.
- `./formmorpheus agents install` writes the entries for Claude Code and Grok (`.mcp.json`), Codex (`.codex/config.toml`), Cursor (`.cursor/mcp.json`) and Antigravity, and copies this skill pack. `--dry-run` shows what it would write.
- The generated list of tools and commands is `agents/manifest.json` (`mcp.tools`, `mcp.read_only`, `mcp.approval_gated`, `mcp.asks_first`, `mcp.commands`). Read it rather than counting.

## The classes

Each tool's description starts with its class, and its annotations say it too (`readOnlyHint`).

| Class | Tools | What happens |
| --- | --- | --- |
| Reads | `get_context`, `list_movies`, `get_movie`, `get_movie_picture`, `list_characters`, `list_voices`, `list_subtitles`, `comfy_status`, `comfy_workflows`, `comfy_job`, `list_commands` | runs at once; refused only when the person blocked agents |
| Changes the library | `manage_movie`, and `run_command` for a command of that class | runs when the person allowed outside agents; otherwise asks in the window (deny, once, always; `run_command` gets deny or once only), and with no window open it is refused |
| Asks first | `export_movie`, `import_file`, `add_character`, `add_voice`, `set_subtitles`, `comfy_generate`, `transform_content`, `retime_keys` | always asks the person in the window (deny, once), then the window carries it out; with no window open it is refused at once with "Open FormMorpheus first" |

The rules live in `_gate` in `backend/app/routers/mcp.py`. The person's standing choice (ask, allowed, blocked) is `backend/app/services/agent_access.py`. An agent tab the person opened in the app's own dock carries an in-app token and is not asked for library changes; it is still asked before an export or an import.

## A good session

1. `get_context`: the version, the library folder, whether the window is open, whether outside agents are allowed, and what ffmpeg can encode.
2. `list_movies`, then `get_movie {movie}` for one movie's size, frame rate, length, tracks and content. `get_movie_picture {movie}` shows the poster and the preview.
3. Changes: `manage_movie {action: create, name, width, height, fps, seconds}`, `{action: rename, movie, to}`, `{action: duplicate, movie}`, `{action: delete, movie}` (to Recently Deleted, never erased), `{action: restore, movie}` (a name, or the id `run_command {id: list_deleted}` gives). Check each with `list_movies`.
4. `export_movie {movie, format}` (optional `width`, `height`, `from`, `to` in movie frames with `to` not included, `quality`, `audio`, `name`). The file lands in the app's Exports folder and the answer gives its path.
5. `import_file {path, movie, at?, track?}`: `path` must be an exact absolute path to a regular file inside the library folder (no `~`, no `..`, no spaces around it, not a link out, not a hard link); copy the file there first.
6. `list_characters {query?}` reads the Characters library (one `.fmo` per character in the data folder's `Characters` folder). `add_character {character, movie?, at?}` asks first, then the window opens `movie` (or uses the open one), places a copy of the character with fresh ids at `at` or the Playhead, and saves the movie; the answer gives `content`, `movie` and `saved`.
7. `list_voices {engine?}` reads which voice engines are ready (`builtin`, `local`, `online`) and their voices. `add_voice {text, engine?, voice?, language?, speed?, model?, movie?, at?}` asks first, then the window speaks the text, places the sound on the Timeline at `at` or the Playhead, and saves the movie. See `sub-skills/ai-voice`.
8. `list_subtitles {movie}` reads the movie's subtitles: whether the video shows them, the look, and each line in seconds and frames. `set_subtitles {movie?, lines?, srt?, mode?, show?, from_voices?, style?}` asks first, then the window changes the subtitles of the open movie (or `movie`, which it opens) and saves. See `sub-skills/subtitles`.
9. `comfy_status` reads the person's Comfy server (address, reachable, generation pack installed and recent enough, memory profile, device, whether a key is stored; never the key). `comfy_workflows` lists the workflows with their slots and whether each is ready. `comfy_generate {mode, prompt?, seed?, slots?, movie?}` asks first, then the window sends the blocks selected on its Timeline to Comfy (modes `fluid`, `animate`, `erase`, `add`, `relight`, `matte`, `upscale`), waits for the job, places the results on new tracks at the source's start and saves; the answer gives `blocks`, `movie` and `saved`. `comfy_job {job}` reads one job's state and result files. Check `comfy_status` and `comfy_workflows` first: the pack may be missing, and a workflow may lack models.
10. `transform_content {content, movie?, frame?, mode?, x?, y?, scale_x?, scale_y?, skew_x?, skew_y?, rotation?}` asks first, then the window sets one content's Move and Scale values and saves. `content` is an id from `get_movie` (each item lists `id`, its unkeyed `transform` and `keyed`), or a name only one content has; a shared name is refused with the ids. `x`, `y` are movie pixels from the frame's centre; `scale_x`, `scale_y` percent (unequal for squash and stretch, negative to mirror, never 0); `skew_x`, `skew_y` degrees, at most 85 either way; `rotation` degrees. `frame` is a movie frame (default the playhead). `mode` `key` writes Move keys there, `base` sets the unkeyed transform, `auto` keys a content that already has Move keys. The answer gives the values shown afterwards; with `base` on a keyed content it says the keys still drive it. See `sub-skills/stage-editing`.
11. `retime_keys {content, movie?, lane?, from?, to?, percent | length, keep?}` asks first, then the window stretches or squeezes one content's keys in time and saves. `get_movie` lists each content's key frames per lane, counted from its own start; `lane`, `from` and `to` narrow which keys move. `percent` 200 doubles the time between the first and last key, `length` sets that span in frames (both ends counted); `keep` start holds the first key, end the last. Keys stay whole frames and inside the content; a change that would merge keys or leave the content is refused. See `sub-skills/key-editing`.
12. `list_commands` shows the commands that are not tools (Recently Deleted, Exports, stacks, tags, fonts, ffmpeg's encoders); `run_command {id, params}` runs one.

## Refusals

Every refusal is one plain sentence. Pass it to the person as it is.

- Outside agents are off: ask the person to open FormMorpheus and allow outside agents.
- Blocked: the person turned agents off in Preferences; do not retry.
- Open FormMorpheus first: export, import, add_character, add_voice, set_subtitles, comfy_generate, transform_content and retime_keys need the window.
- The person said no: do not ask again at once; a repeat within `DECLINE_PAUSE` seconds is refused without asking.
- Nobody answered within the wait: the question expired; ask the person to answer in the window.

## Limits

The waits are `CONSENT_WAIT` (90 seconds for the person's answer), `EXPORT_WAIT` and `IMPORT_WAIT` in `routers/mcp.py`. A file name, a movie name or a path outside the library folder is refused with what to do instead. An argument a tool does not take, or of the wrong type, is a tool error that lists what it takes; send only the listed arguments. A call whose arguments are too long to show in the question is refused. No tool returns the window key, the agent key, a ticket or a token.

`/mcp` needs the agent key (`Authorization: Bearer`, from `mcp-agent.key` in the data folder) or an agent tab's token; `./formmorpheus mcp` sends it. A 403 means the key is missing or stale: restart the client after the engine restarts.
