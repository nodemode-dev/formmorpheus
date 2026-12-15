"""Claude Code in a dock tab, and the in-app token each agent tab gets: a secret good only while its tab is open, which
marks that tab's MCP calls as the person's own. FormDeck 0.46.3's services/claude_code.py with this app's names, without
the Chat run (this app's dock has no Chat tab)."""
import hmac
import json
import os
import secrets
import threading
import time
from pathlib import Path

from app.core import config
from app.services import agent_extra, agent_lookup, terminal

agent_extra.register(agent_lookup)
OVERRIDES = {"claude": ("FORMMORPHEUS_CLAUDE_BIN",), "codex": ("FORMMORPHEUS_CODEX_BIN",), "cursor": ("FORMMORPHEUS_CURSOR_BIN",), "antigravity": ("FORMMORPHEUS_ANTIGRAVITY_BIN",), "grok": ("FORMMORPHEUS_GROK_BIN",),
             "opencode": ("FORMMORPHEUS_OPENCODE_BIN",), "ollama": ("FORMMORPHEUS_OLLAMA_BIN",)}
SHELL_WAIT = 10.0
CHECK_WAIT = 15.0
TOKENS: dict[str, Path | None] = {}
TOKEN_NAMES: dict[str, str] = {}
FILES: dict[str, list[Path]] = {}
BESIDE = ".formmorpheus-tab"
PASTE = ("\x1b[200~", "\x1b[201~")
TOKEN_DIR = "AgentTokens"
INAPP_HEADER = "x-formmorpheus-inapp"
INAPP_NAME = "Claude Code in FormMorpheus"
SERVER_NAME = "formmorpheus_tab"
NOTE = ("You are Claude Code running inside FormMorpheus, the animation studio open on this computer. "
        "Work on the person's movies with the formmorpheus_tab MCP server's tools: start with get_context, list_movies shows the library, "
        "get_movie and get_movie_picture look inside a movie, manage_movie creates, renames, duplicates, deletes and restores, "
        "and export_movie and import_file are carried out by the open window after the person agrees. list_commands shows the rest. "
        "Use the formmorpheus skill when it is available.")
_cache: dict = {"at": 0.0, "value": None}


def child_env(path: str | None = None, extra: dict | None = None) -> dict:
    env = agent_lookup.child_env(path, base=terminal.base_env(), extra=extra, shell_timeout=SHELL_WAIT)
    env.setdefault("ENABLE_TOOL_SEARCH", "false")
    return env


def located(kind: str, fresh: bool = False) -> agent_lookup.Found:
    found = agent_lookup.find(kind, setting=None, override_vars=OVERRIDES.get(kind, ()), shell_timeout=SHELL_WAIT, fresh=fresh)
    return agent_lookup.check(found, child_env(found.path), CHECK_WAIT, fresh)


def usable(kind: str) -> agent_lookup.Found:
    found = located(kind)
    return found if found.state == "runs" else located(kind, fresh=True)


def said(found: agent_lookup.Found) -> str:
    return agent_lookup.sentence(found, agent_lookup.install(found.program))


def info(fresh: bool = False) -> dict:
    if not fresh and _cache["value"] is not None and time.time() - _cache["at"] < 60:
        return _cache["value"]
    found = located("claude", fresh)
    _cache["value"], _cache["at"] = agent_lookup.answer(found, agent_lookup.install("claude")), time.time()
    return _cache["value"]


def issue() -> tuple[str, str]:
    token = secrets.token_urlsafe(32)
    folder = config.data_dir() / TOKEN_DIR
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    path = folder / f"mcp-{secrets.token_hex(8)}.json"
    body = json.dumps({"mcpServers": {SERVER_NAME: {"type": "http", "url": terminal.engine_url() + "/mcp", "headers": {INAPP_HEADER: token}}}})
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(body)
    TOKENS[token] = path
    return token, str(path)


def issue_plain(name: str) -> str:
    token = secrets.token_urlsafe(32)
    TOKENS[token] = None
    TOKEN_NAMES[token] = name
    return token


def revoke(token: str) -> None:
    TOKEN_NAMES.pop(token, None)
    path = TOKENS.pop(token, None)
    for gone in ([path] if path is not None else []) + FILES.pop(token, []):
        try:
            gone.unlink()
            if gone.parent.name == BESIDE:
                gone.parent.rmdir()
        except OSError:
            pass


def _private_file(path: Path, text: str) -> Path:
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(text)
    return path


def note_file(token: str, text: str = NOTE) -> str:
    folder = config.data_dir() / TOKEN_DIR
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    path = _private_file(folder / f"note-{secrets.token_hex(8)}.txt", text)
    FILES.setdefault(token, []).append(path)
    return str(path)


def spaced(word: str) -> bool:
    return any(c in word for c in " \t")


def beside(folder: Path, token: str, *paths: str) -> list[str]:
    home = folder / BESIDE
    home.mkdir(mode=0o700, exist_ok=True)
    out = []
    for path in paths:
        source = Path(path) if Path(path).is_absolute() else folder / path
        copy = _private_file(home / f"{secrets.token_hex(8)}{source.suffix}", source.read_text(encoding="utf-8"))
        FILES.setdefault(token, []).append(copy)
        out.append(os.path.join(BESIDE, copy.name))
    return out


def windows_words(path: str, mcp_file: str, token: str, folder: Path, text: str = NOTE) -> tuple[str, str, str]:
    note = note_file(token, text)
    path, mcp_file, note = agent_lookup.short_name(path), agent_lookup.short_name(mcp_file), agent_lookup.short_name(note)
    if spaced(mcp_file) or spaced(note):
        mcp_file, note = beside(folder, token, mcp_file, note)
    return path, mcp_file, note


def pasted(text: str) -> str:
    return PASTE[0] + text + PASTE[1] + "\r"


def type_when_ready(session: terminal.Session, text: str, limit: float = 45.0) -> None:
    def wait() -> None:
        started, seen, still = time.time(), "", 0.0
        while session.alive and time.time() - started < limit:
            time.sleep(0.3)
            now = session.scrollback()[-2000:]
            still = still + 0.3 if now and now == seen else 0.0
            seen = now
            if still >= 1.5:
                terminal.write(session.id, pasted(text))
                return
    threading.Thread(target=wait, name=f"first-message-{session.id}", daemon=True).start()


def revoke_all() -> None:
    for token in list(TOKENS):
        revoke(token)


def sweep() -> None:
    folder = config.data_dir() / TOKEN_DIR
    for stale in [*folder.glob("mcp-*.json"), *folder.glob("note-*.txt")] if folder.is_dir() else []:
        try:
            stale.unlink()
        except OSError:
            pass


def is_inapp(value) -> bool:
    if not isinstance(value, str) or not value:
        return False
    for token in list(TOKENS):
        if hmac.compare_digest(value.encode("utf-8"), token.encode("utf-8")):
            _forget_file(token)
            return True
    return False


def _forget_file(token: str) -> None:
    """The tab's config file holds its token; once the tab has connected it is deleted, so it does not sit on disk."""
    path = TOKENS.get(token)
    if path is None:
        return
    TOKENS[token] = None
    try:
        path.unlink()
    except OSError:
        pass


def inapp_name(value) -> str:
    if isinstance(value, str) and value:
        for token, name in list(TOKEN_NAMES.items()):
            if hmac.compare_digest(value.encode("utf-8"), token.encode("utf-8")):
                return name
    return INAPP_NAME


def workdir() -> Path:
    raw = (os.environ.get("FORMMORPHEUS_AGENT_DIR") or "").strip()
    folder = Path(raw).expanduser() if raw else config.data_dir() / "Agent"
    folder.mkdir(parents=True, exist_ok=True)
    return folder


def tab_argv(path: str, mcp_file: str, prompt: str | None, resume: str | None = None, note: str | None = None) -> list[str]:
    cmd = [path, "--mcp-config", mcp_file, "--allowedTools", f"mcp__{SERVER_NAME}"] + (["--append-system-prompt-file", note] if note else ["--append-system-prompt", NOTE])
    if resume:
        cmd += ["--resume", resume]
    if prompt:
        cmd.append(prompt)
    return agent_lookup.start_argv(cmd)


def launch(path: str, prompt: str | None, resume: str | None, mcp_file: str, token: str, folder: Path) -> tuple[list[str], str | None]:
    try:
        return tab_argv(path, mcp_file, prompt, resume), None
    except agent_lookup.CommandLineRefused:
        if not agent_lookup.windows():
            raise
    path, mcp_file, note = windows_words(path, mcp_file, token, folder)
    try:
        return tab_argv(path, mcp_file, prompt, resume, note), None
    except agent_lookup.CommandLineRefused:
        if not prompt:
            raise
    return tab_argv(path, mcp_file, None, resume, note), prompt


def status() -> dict:
    tab = next((s.describe() for s in terminal.SESSIONS.values() if s.kind == "claude" and s.alive), None)
    note = ""
    try:
        folder = str(workdir())
    except OSError as exc:
        folder, note = "", f"The agent folder cannot be created: {exc.strerror or exc}"
    return info(fresh=True) | {"folder": folder, "terminal": tab, "binNote": note}


def open_tab(prompt: str | None = None, cols: int = 100, rows: int = 30, fresh: bool = False, resume: str | None = None) -> dict:
    running = next((s for s in terminal.SESSIONS.values() if s.kind == "claude" and s.alive), None)
    if running is not None and not fresh and not resume:
        if prompt:
            terminal.write(running.id, pasted(prompt))
        return running.describe()
    found = usable("claude")
    if found.state != "runs":
        raise LookupError(said(found))
    title = "Claude Code (resumed)" if resume else "Claude Code"
    token, mcp_file = issue()
    try:
        folder = workdir()
        cmd, later = launch(found.path, prompt, resume, mcp_file, token, folder)
        session = terminal.open_session(str(folder), cols, rows, title, cmd, child_env(found.path), "claude")
    except BaseException:
        revoke(token)
        raise
    session.on_close.append(lambda: revoke(token))
    if later:
        type_when_ready(session, later)
    return session.describe()
