"""Codex, Cursor, Antigravity and Grok in dock tabs, and the one status answer for all five agent programs (dock contract
clause 10). FormDeck 0.46.3's services/agent_programs.py with this app's names."""
import json
import os
import subprocess
import threading
import time
from pathlib import Path

from app.core import config
from app.services import agent_lookup, claude_code, terminal

TOKEN_VAR = "FORMMORPHEUS_INAPP_TOKEN"
CLAUDE_INSTALL = agent_lookup.install("claude")
PROGRAMS = {
    "codex": {"title": "Codex", "name": "Codex in FormMorpheus", "install": agent_lookup.install("codex"), "config": (".codex", "config.toml")},
    "cursor": {"title": "Cursor", "name": "Cursor in FormMorpheus", "install": agent_lookup.install("cursor"), "config": (".cursor", "mcp.json")},
    "antigravity": {"title": "Antigravity", "name": "Antigravity in FormMorpheus", "install": agent_lookup.install("antigravity"), "config": (".agents", "mcp_config.json")},
    "grok": {"title": "Grok Build", "name": "Grok Build in FormMorpheus", "install": agent_lookup.install("grok"), "config": (".", ".mcp.json")},
    "opencode": {"title": "OpenCode", "name": "OpenCode in FormMorpheus", "install": agent_lookup.install("opencode"), "config": (".", "opencode.json")},
    "ollama": {"title": "Ollama", "name": "Ollama in FormMorpheus", "install": agent_lookup.install("ollama"), "config": None},
}
OWN_FOLDER = ("antigravity", "grok", "opencode")
OPENCODE_SCHEMA = "https://opencode.ai/config.json"
OLLAMA_WAIT = 15.0
TAB_ENTRY = claude_code.SERVER_NAME
_cache: dict = {"at": 0.0, "value": None}


def claude_signed_in(path: str) -> bool | None:
    if os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("CLAUDE_CODE_OAUTH_TOKEN"):
        return True
    try:
        out = agent_lookup.run([path, "auth", "status"], claude_code.child_env(path), claude_code.CHECK_WAIT)
        data = json.loads(out.stdout)
    except (OSError, subprocess.SubprocessError, ValueError):
        return None
    return bool(data.get("loggedIn")) if isinstance(data, dict) and "loggedIn" in data else None


def status(fresh: bool = False) -> dict:
    if config.ANDROID:
        return {}
    if not fresh and _cache["value"] is not None and time.time() - _cache["at"] < 60:
        return _cache["value"]
    found = claude_code.located("claude", fresh)
    out = {"claude": agent_lookup.answer(found, CLAUDE_INSTALL)
           | {"signedIn": claude_signed_in(found.path) if found.state == "runs" else None, "install": CLAUDE_INSTALL, "title": "Claude Code"}}
    for kind, program in PROGRAMS.items():
        found = claude_code.located(kind, fresh)
        out[kind] = agent_lookup.answer(found, program["install"]) | {"signedIn": None, "install": program["install"], "title": program["title"], "label": program["title"]}
    address = _ollama().get("base_url") or ""
    if address and not out["ollama"]["installed"] and _answers(_ollama()):
        out["ollama"]["server"] = address
        out["ollama"]["said"] = f"An Ollama server answers at {address}. Choose Ollama in Preferences, Providers to use its models in the Assistant tab."
    _cache["value"], _cache["at"] = out, time.time()
    return out


def _ollama() -> dict:
    from app.services import providers

    return providers.find(providers.stored()[0], "ollama") or {}


def _answers(p: dict) -> bool:
    from app.services import providers

    return providers.answers(p)


def _ollama_argv(path: str) -> list[str]:
    model = str(_ollama().get("model") or "")
    if not model:
        try:
            listed = agent_lookup.run([path, "list"], claude_code.child_env(path), OLLAMA_WAIT)
            rows = [line.split()[0] for line in (listed.stdout or "").splitlines()[1:] if line.strip()]
            model = rows[0] if rows else ""
        except (OSError, subprocess.SubprocessError, agent_lookup.CommandLineRefused):
            model = ""
    if not model:
        raise LookupError("Ollama has no model on this computer yet: run ollama pull and a model name in a terminal, then open Ollama again.")
    return [path, "run", model]


def tab_folder(kind: str) -> Path:
    folder = config.data_dir() / "agent-tabs" / kind
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    return folder


def _mcp_file(folder: Path, kind: str = "antigravity") -> Path:
    sub, name = PROGRAMS[kind]["config"]
    return folder / sub / name


def _tab_entry(kind: str, token: str) -> dict:
    url = terminal.engine_url() + "/mcp"
    if kind == "opencode":
        return {"type": "remote", "url": url, "enabled": True, "headers": {claude_code.INAPP_HEADER: token}}
    if kind == "grok":
        return {"type": "http", "url": url, "headers": {claude_code.INAPP_HEADER: token}}
    return {"serverUrl": url, "headers": {claude_code.INAPP_HEADER: token}}


def _table_key(kind: str) -> str:
    return "mcp" if kind == "opencode" else "mcpServers"


def _servers(path: Path, kind: str = "antigravity") -> dict:
    data = json.loads(path.read_text(encoding="utf-8") or "{}") if path.exists() else {}
    if not isinstance(data, dict) or not isinstance(data.get(_table_key(kind), {}), dict):
        raise OSError(f"{path} is not an MCP servers file FormMorpheus can read, so it was left alone")
    return data


def _replace(path: Path, data: dict) -> None:
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    part = path.with_name(path.name + f".part-{os.getpid()}")
    with os.fdopen(os.open(part, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
        f.write(json.dumps(data, indent=2) + "\n")
    os.replace(part, path)


def write_tab_entry(folder: Path, token: str, kind: str = "antigravity") -> None:
    path = _mcp_file(folder, kind)
    data = _servers(path, kind)
    if kind == "opencode":
        data.setdefault("$schema", OPENCODE_SCHEMA)
    data.setdefault(_table_key(kind), {})[TAB_ENTRY] = _tab_entry(kind, token)
    _replace(path, data)


def remove_tab_entry(folder: Path, token: str, kind: str = "antigravity") -> None:
    path = _mcp_file(folder, kind)
    try:
        data = _servers(path, kind)
        entry = data.get(_table_key(kind), {}).get(TAB_ENTRY)
        if not isinstance(entry, dict) or (entry.get("headers") or {}).get(claude_code.INAPP_HEADER) != token:
            return
        del data[_table_key(kind)][TAB_ENTRY]
        _replace(path, data)
    except (OSError, ValueError):
        return


def config_text(kind: str) -> str:
    url = terminal.engine_url() + "/mcp"
    if kind == "codex":
        return f'[mcp_servers.{TAB_ENTRY}]\nurl = "{url}"\nenv_http_headers = {{ "{claude_code.INAPP_HEADER}" = "{TOKEN_VAR}" }}\n'
    return json.dumps({"mcpServers": {TAB_ENTRY: {"url": url, "headers": {claude_code.INAPP_HEADER: "${env:" + TOKEN_VAR + "}"}}}}, indent=2) + "\n"


def ours(kind: str, text: str) -> bool:
    if kind == "codex":
        lines = [line for line in text.splitlines() if line.strip()]
        return len(lines) == 3 and lines[0] == f"[mcp_servers.{TAB_ENTRY}]" and lines[1].startswith("url = ") and lines[2].startswith("env_http_headers = ")
    try:
        data = json.loads(text)
    except ValueError:
        return False
    return isinstance(data, dict) and list(data) == ["mcpServers"] and isinstance(data["mcpServers"], dict) and list(data["mcpServers"]) == [TAB_ENTRY]


def write_config(kind: str, folder: Path) -> bool:
    sub, name = PROGRAMS[kind]["config"]
    path = folder / sub / name
    text = config_text(kind)
    try:
        if path.exists():
            had = path.read_text(encoding="utf-8", errors="replace")
            if had == text:
                return True
            if not ours(kind, had):
                return False
            path.unlink()
        path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(text)
    except OSError:
        return False
    return True


def open_tab(kind: str, cols: int = 100, rows: int = 30) -> dict:
    program = PROGRAMS[kind]
    found = claude_code.usable(kind)
    if found.state != "runs":
        raise LookupError(claude_code.said(found))
    if kind == "ollama":
        argv = agent_lookup.start_argv(_ollama_argv(found.path))
        session = terminal.open_session(str(Path.home()), cols, rows, program["title"], argv, claude_code.child_env(found.path), kind)
        return session.describe() | {"mcpConfig": False}
    own = tab_folder(kind) if kind in OWN_FOLDER else None
    folder = own or claude_code.workdir()
    token = claude_code.issue_plain(program["name"])
    try:
        if own:
            write_tab_entry(own, token, kind)
        wrote = True if own else write_config(kind, folder)
        session = terminal.open_session(str(folder), cols, rows, program["title"], agent_lookup.start_argv([found.path]), claude_code.child_env(found.path, {TOKEN_VAR: token}), kind)
    except BaseException:
        claude_code.revoke(token)
        if own:
            remove_tab_entry(own, token, kind)
        raise
    session.on_close.append(lambda: claude_code.revoke(token))
    if own:
        session.on_close.append(lambda: remove_tab_entry(own, token, kind))
    return session.describe() | {"mcpConfig": wrote}


def title(kind: str) -> str:
    return "Claude Code" if kind == "claude" else PROGRAMS[kind]["title"]


def _forget_when_done(session: terminal.Session) -> None:
    def wait() -> None:
        while session.alive:
            time.sleep(1.0)
        agent_lookup.forget()
        _cache["value"] = None
        claude_code._cache["value"] = None
    threading.Thread(target=wait, name=f"install-{session.id}", daemon=True).start()


def install_tab(kind: str, cols: int = 100, rows: int = 30) -> dict:
    if kind != "claude" and kind not in PROGRAMS:
        raise KeyError(kind)
    name = f"Install {title(kind)}"
    running = next((s for s in terminal.SESSIONS.values() if s.kind == "shell" and s.alive and s.title == name), None)
    if running is not None:
        return running.describe()
    env = terminal.base_env()
    argv = agent_lookup.install_argv(kind, env)
    if not argv:
        raise LookupError(f"FormMorpheus has no install command for {title(kind)} on this computer.")
    session = terminal.open_session(str(Path.home()), cols, rows, name, argv, env, "shell")
    _forget_when_done(session)
    return session.describe() | {"install": agent_lookup.install(kind)}
