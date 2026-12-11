"""The window key and the guard in front of every /api/ route and /mcp.

Three callers, three credentials: the window holds the window key (the desktop shell reads it from the engine's stdout;
a browser window claims it once with the launcher's one-time code), outside agents hold the agent key
(core/agent_key.py, good on /mcp only), and agent tabs in the dock hold their tab token (good on /mcp only). The engine
keeps SHA-256 digests, never a key in a file."""
import hashlib
import hmac
import json
import os
import posixpath
import secrets
import stat
import sys
import time
from collections.abc import Callable
from pathlib import Path
from urllib.parse import parse_qs

from fastapi import APIRouter, HTTPException, Request

HEADER = "x-formmorpheus-window-key"
STDOUT_ENV = "FORMMORPHEUS_WINDOW_KEY_STDOUT"
CLAIM_ENV = "FORMMORPHEUS_WINDOW_CLAIM_CODE"
CLAIM_PRINT_ENV = "FORMMORPHEUS_WINDOW_CLAIM_PRINT"
LINE = "formmorpheus-window-key: "
CLAIM_LINE = "formmorpheus window: open "
REFUSED = "Only the FormMorpheus window can do this"
AGENT_REFUSED = ("FormMorpheus's MCP server needs its agent key. Connect through FormMorpheus's stdio bridge (./formmorpheus mcp), "
                 "or run ./formmorpheus agents install to set up Claude Code, Codex, Cursor and Antigravity.")
CLAIM_CLOSED = ("This engine hands its window key only to the window it opened. Open FormMorpheus (the app, or the address "
                "./formmorpheus printed in its terminal).")
SECOND_CLAIM = "The window key was already given to a window of this engine."
CODE_MAX = 200
TICKET_LIFE = 30.0
GUARDED = ("/api",)
OPEN = ("/api/window/key", "/api/health")
AGENT_PATHS = ("/mcp",)
CALLER = "formmorpheus_caller"
SESSION_FILE = "window-session.json"
SESSION_MAX = 4096


def _digest(value: str) -> bytes:
    return hashlib.sha256(value.encode("utf-8")).digest()


KEY = secrets.token_urlsafe(32)
# popped at import, so terminals, agent tabs and tools the engine starts never inherit it
_CLAIM_GIVEN = os.environ.pop(CLAIM_ENV, "").strip()
_PRINT_GIVEN = os.environ.pop(CLAIM_PRINT_ENV, "") == "1"
CLAIM_CODE = _CLAIM_GIVEN or secrets.token_urlsafe(18)
STATE = {"claimed": False, "secondClaim": False}
_DIGESTS: dict[str, bytes] = {"key": _digest(KEY)}
_SESSION: dict[str, Path | None] = {"path": None}
TICKETS: dict[str, float] = {}

router = APIRouter(prefix="/api/window", tags=["window"])


def stdout_mode() -> bool:
    return os.environ.get(STDOUT_ENV) == "1"


def _same(given, digest: bytes) -> bool:
    return isinstance(given, str) and bool(given) and len(given) <= CODE_MAX and hmac.compare_digest(_digest(given), digest)


def valid(value) -> bool:
    return _same(value, _DIGESTS["key"])


def require(request: Request) -> None:
    if not valid(request.headers.get(HEADER)):
        raise HTTPException(403, REFUSED)


def _record_mac(key_digest: bytes) -> str:
    """Keyed by the claim code, which only the launcher's environment holds, so a record written by anyone else fails."""
    return hmac.new(CLAIM_CODE.encode("utf-8"), SESSION_FILE.encode("ascii") + b"\n" + key_digest, hashlib.sha256).hexdigest()


def _read_private(target: Path) -> str:
    fd = os.open(target, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0))
    try:
        info = os.fstat(fd)
        if not stat.S_ISREG(info.st_mode) or info.st_size > SESSION_MAX:
            raise ValueError("not a session record")
        if os.name != "nt" and (info.st_uid != os.getuid() or info.st_mode & 0o077):
            raise ValueError("the session record is not private")
        with os.fdopen(fd, "r", encoding="utf-8") as handle:
            fd = -1
            return handle.read(SESSION_MAX)
    finally:
        if fd >= 0:
            os.close(fd)


def _save() -> None:
    """The key's digest and a MAC: after a dev reload the new process takes the window's key back, and the claim stays closed."""
    target = _SESSION["path"]
    if target is None or not STATE["claimed"]:
        return
    record = {"key": _DIGESTS["key"].hex(), "mac": _record_mac(_DIGESTS["key"])}
    temp = target.with_name(f".{SESSION_FILE}.{secrets.token_hex(6)}")
    try:
        fd = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(record, handle)
        os.replace(temp, target)
    except OSError:
        temp.unlink(missing_ok=True)


def restore(data: Path) -> bool:
    if not _CLAIM_GIVEN or stdout_mode():
        return False
    target = Path(data) / SESSION_FILE
    _SESSION["path"] = target
    try:
        record = json.loads(_read_private(target))
        key = bytes.fromhex(record["key"])
        if len(key) != 32 or not hmac.compare_digest(str(record["mac"]), _record_mac(key)):
            target.unlink(missing_ok=True)
            return False
        _DIGESTS["key"] = key
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return False
    STATE["claimed"] = True
    return True


def claim_printable() -> bool:
    """The claim address is shown only on a terminal: an agent that started the engine from its shell tool never sees it."""
    if stdout_mode():
        return False
    if _PRINT_GIVEN or os.environ.get(CLAIM_PRINT_ENV) == "1":
        return True
    try:
        return sys.stderr.isatty()
    except (AttributeError, ValueError):
        return False


def claim_line(base: str) -> str:
    return f"{CLAIM_LINE}{base.rstrip('/')}/#claim={CLAIM_CODE}"


def announce(base: str) -> bool:
    if not claim_printable():
        return False
    print(claim_line(base), file=sys.stderr, flush=True)
    return True


def code_matches(code) -> bool:
    return _same(code, _digest(CLAIM_CODE))


def claim(code=None) -> str | None:
    if not code_matches(code):
        return None
    if STATE["claimed"]:
        STATE["secondClaim"] = True
        return None
    STATE["claimed"] = True
    _save()
    return KEY


def ticket() -> str:
    now = time.monotonic()
    for old in [t for t, at in TICKETS.items() if now - at > TICKET_LIFE]:
        TICKETS.pop(old, None)
    value = secrets.token_urlsafe(24)
    TICKETS[value] = now
    return value


def spend(value) -> bool:
    if not isinstance(value, str) or not value:
        return False
    at = TICKETS.pop(value, None)
    return at is not None and time.monotonic() - at <= TICKET_LIFE


@router.post("/key")
async def claim_key(request: Request) -> dict:
    if stdout_mode():
        raise HTTPException(404, "Not Found")
    if not STATE["claimed"] and not claim_printable() and not _CLAIM_GIVEN:
        raise HTTPException(404, CLAIM_CLOSED)
    try:
        body = await request.json()
    except ValueError:
        body = {}
    code = body.get("code") if isinstance(body, dict) else None
    key = claim(code)
    if key is None:
        if STATE["claimed"] and code_matches(code):
            raise HTTPException(409, SECOND_CLAIM)
        raise HTTPException(403, CLAIM_CLOSED)
    return {"key": key}


@router.get("/key")
def key_state() -> dict:
    return {"claimed": STATE["claimed"], "secondClaim": STATE["secondClaim"], "packaged": stdout_mode()}


@router.post("/ticket")
def stream_ticket(request: Request) -> dict:
    require(request)
    return {"ticket": ticket()}


def normal(path: str) -> str:
    clean = posixpath.normpath("/" + path.lstrip("/")) if path else "/"
    return "/" + clean.lstrip("/")


def _under(path: str, prefix: str) -> bool:
    return path == prefix or path.startswith(prefix + "/")


def is_agent_path(path: str) -> bool:
    return any(_under(path, p) for p in AGENT_PATHS)


def guarded(path: str) -> bool:
    return any(_under(path, p) for p in GUARDED) or is_agent_path(path)


def _headers(scope) -> dict[str, str]:
    return {k.decode("latin-1").lower(): v.decode("latin-1") for k, v in scope.get("headers", [])}


def bearer(headers: dict[str, str]) -> str | None:
    scheme, _, value = headers.get("authorization", "").partition(" ")
    return value.strip() if scheme.lower() == "bearer" and value.strip() else None


class WindowKeyGuard:
    """Deny by default: every path under /api and /mcp needs a credential except the OPEN list. A path that is not
    already in its plain form (empty segments, dot segments, a trailing slash) is refused rather than guessed at."""

    def __init__(self, app, tab_token: Callable[[dict[str, str]], bool] | None = None) -> None:
        self.app = app
        self.tab_token = tab_token

    def caller(self, scope, path: str) -> str | None:
        headers = _headers(scope)
        if valid(headers.get(HEADER)):
            return "window"
        if is_agent_path(path):
            from app.core import agent_key

            if agent_key.valid(bearer(headers)):
                return "agent"
            if self.tab_token is not None and self.tab_token(headers):
                return "tab"
        return None

    async def __call__(self, scope, receive, send) -> None:
        if scope["type"] not in ("http", "websocket"):
            await self.app(scope, receive, send)
            return
        raw = str(scope.get("path", ""))
        path = normal(raw)
        if not guarded(path):
            await self.app(scope, receive, send)
            return
        if scope["type"] == "websocket":
            given = parse_qs(scope.get("query_string", b"").decode("latin-1")).get("ticket", [""])[0]
            if raw == path and spend(given):
                await self.app(scope, receive, send)
                return
            await send({"type": "websocket.close", "code": 4403})
            return
        if scope.get("method") == "OPTIONS" or (raw == path and raw in OPEN):
            await self.app(scope, receive, send)
            return
        who = self.caller(scope, path) if raw == path else None
        if who is not None:
            await self.app({**scope, CALLER: who}, receive, send)
            return
        # 403, not 401: a 401 on /mcp starts an OAuth sign-in in MCP clients
        body = json.dumps({"detail": AGENT_REFUSED if is_agent_path(path) else REFUSED}).encode("utf-8")
        await send({"type": "http.response.start", "status": 403, "headers": [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())]})
        await send({"type": "http.response.body", "body": body})
