"""The window's localStorage, kept in the data folder of the Android app. The WebView keeps it by origin, and the engine's
port is part of the origin: when another program holds the last port, the window would start as on its first day.

script() puts the entries back before the page's first script and sends later changes to PUT /api/window/store."""
import json
import os
import re
import secrets
import threading
from pathlib import Path

from app.core import agent_key, form_secrets, window_key

FILE_NAME = "window-store.json"
MAX_BYTES = 8 * 1024 * 1024
BODY_MAX = 2 * MAX_BYTES
KEY_MIN = 8
PAGES_KEPT = 4
# read by Python and by the script, so both skip the same names: "x.key" and "windowKey", not "x.keys" or "keyLayout"
SECRET_WORD = r"token|secret|passw|passphrase|passcode|credential|bearer|api[-_. ]?key|private[-_. ]?key|(^|[^a-z])o?auth(?!or($|[^i]))"
SECRET_KEY = r"(^|[^A-Za-z])(key|Key|KEY)($|[^A-Za-z])|[a-z0-9]Key($|[^a-z])"

_lock = threading.Lock()
_seen: dict[str, dict[str, int]] = {}


def secret_name(name: str) -> bool:
    return bool(re.search(SECRET_WORD, name, re.I) or re.search(SECRET_KEY, name))


def _held_keys(data: Path) -> set[str]:
    found = [window_key.KEY, window_key.CLAIM_CODE, agent_key.read(data)]
    try:
        found += [form_secrets.get(name) for name in form_secrets.names()]
    except form_secrets.SecretsError:
        pass
    keys = {k for k in found if k and len(k) >= KEY_MIN}
    return keys | {json.dumps(k)[1:-1] for k in keys}


def _clean(entries: dict, keys: set[str]) -> dict[str, str]:
    return {k: v for k, v in entries.items()
            if isinstance(k, str) and isinstance(v, str) and not secret_name(k) and not any(key in v or key in k for key in keys)}


def _read(data: Path) -> tuple[dict, str]:
    path = Path(data) / FILE_NAME
    try:
        if path.stat().st_size > MAX_BYTES:
            return {}, ""
        kept = json.loads(path.read_text(encoding="utf-8"))
        return (kept["entries"], str(kept.get("origin", ""))) if isinstance(kept["entries"], dict) else ({}, "")
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return {}, ""


def _write(data: Path, entries: dict[str, str], origin: str) -> None:
    body = json.dumps({"origin": origin, "entries": entries}).encode("ascii")
    while len(body) > MAX_BYTES:
        entries.pop(max(entries, key=lambda k: len(entries[k])))
        body = json.dumps({"origin": origin, "entries": entries}).encode("ascii")
    target = Path(data) / FILE_NAME
    temp = target.with_name(f".{FILE_NAME}.{secrets.token_hex(6)}")
    try:
        fd = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "wb") as handle:
            handle.write(body)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temp, target)
    except OSError:
        temp.unlink(missing_ok=True)
        raise


def save(data: Path, origin: str, page: str, number: int, changes: list[tuple[str, str | None]]) -> None:
    """A value of None removes the entry. A request that a later one of the same page overtook changes nothing it set."""
    with _lock:
        seen = _seen.setdefault(page, {})
        while len(_seen) > PAGES_KEPT:
            _seen.pop(next(iter(_seen)))
        before, last = _read(data)
        entries = dict(before)
        fresh = [(name, value) for name, value in changes if seen.get(name, 0) <= number]
        for name, value in fresh:
            if value is None:
                entries.pop(name, None)
            else:
                entries[name] = value
        entries = _clean(entries, _held_keys(data))
        if entries != before or origin != last:
            _write(data, entries, origin)
        seen.update({name: number for name, _ in fresh})


def script(data: Path, origin: str) -> str:
    with _lock:
        before, last = _read(data)
    entries = _clean(before, _held_keys(data))
    given = {"origin": origin, "header": window_key.HEADER, "run": secrets.token_hex(8), "moved": bool(last) and last != origin,
             "word": SECRET_WORD, "key": SECRET_KEY, "saved": list(entries.items())}
    return f"({_SCRIPT})({json.dumps(given)});"


# The key is read when a save leaves: the shell's own script sets it, and once the window has taken it away
# (io/window-key.ts), the window's fetch adds the header itself.
# A browser lets at most 64 KB leave with keepalive: small entries go first in parts under that, a larger one alone and plain.
_SCRIPT = """function (given) {
  'use strict';
  var local, session, again = false;
  if (window !== window.top || location.origin !== given.origin) return;
  try { local = window.localStorage; session = window.sessionStorage; } catch (e) { return; }
  if (!local || !session) return;
  var MARK = 'formmorpheus-window-run', PART = 48000, WAIT = 250;
  var word = new RegExp(given.word, 'i'), key = new RegExp(given.key);
  var known = new Map(), answered = new Map(), number = 0, timer = 0, leaving = false, queued = false;
  var page = given.run + '-' + Math.random().toString(36).slice(2);
  try {
    again = session.getItem(MARK) === given.run;
    if (!again) {
      session.setItem(MARK, given.run);
      var names = new Set(given.saved.map(function (e) { return e[0]; }));
      if (given.moved) Object.keys(local).forEach(function (k) { if (!names.has(k)) local.removeItem(k); });
      given.saved.forEach(function (e) { try { local.setItem(e[0], e[1]); } catch (err) { /* no room */ } });
    }
  } catch (e) { /* the window starts with what it has */ }
  given.saved.forEach(function (e) { known.set(e[0], again ? undefined : e[1]); });

  function changes() {
    var out = [], i, k, v;
    for (i = 0; i < local.length; i++) {
      k = local.key(i);
      if (k === null || word.test(k) || key.test(k)) continue;
      v = local.getItem(k);
      if (v !== null && known.get(k) !== v) out.push([k, v]);
    }
    known.forEach(function (_, k) { if (local.getItem(k) === null) out.push([k, null]); });
    return out;
  }
  function send(part, small, mine) {
    var headers = { 'Content-Type': 'application/json' }, held = window.__FORMMORPHEUS_WINDOW_KEY;
    if (typeof held === 'string' && held) headers[given.header] = held;
    window.fetch('/api/window/store', { method: 'PUT', headers: headers, keepalive: small, body: JSON.stringify({ page: page, number: mine, changes: part }) }).then(function (res) {
      if (!res.ok) return;
      part.forEach(function (e) {
        if ((answered.get(e[0]) || 0) > mine) return;
        answered.set(e[0], mine);
        if (e[1] === null) known.delete(e[0]); else known.set(e[0], e[1]);
      });
    }, function () { if (small) send(part, false, mine); });
  }
  function flush() {
    clearTimeout(timer);
    timer = 0;
    try {
      var count = new TextEncoder(), part = [], size = 0, large = [];
      changes().forEach(function (e) {
        var n = count.encode(JSON.stringify(e)).length + 1;
        if (n > PART) { large.push(e); return; }
        if (size + n > PART) { send(part, true, ++number); part = []; size = 0; }
        part.push(e);
        size += n;
      });
      if (part.length) send(part, true, ++number);
      large.forEach(function (e) { send([e], false, ++number); });
    } catch (e) { /* the next change tries again */ }
  }
  function later() {
    if (!leaving) { clearTimeout(timer); timer = setTimeout(flush, WAIT); return; }
    if (queued) return;
    queued = true;
    queueMicrotask(function () { queued = false; flush(); });
  }
  ['setItem', 'removeItem', 'clear'].forEach(function (name) {
    var own = Storage.prototype[name];
    Storage.prototype[name] = function () {
      var out = own.apply(this, arguments);
      if (this === local) later();
      return out;
    };
  });
  document.addEventListener('visibilitychange', function () { leaving = document.visibilityState === 'hidden'; if (leaving) flush(); });
  window.addEventListener('pagehide', function () { leaving = true; flush(); });
  window.addEventListener('pageshow', function () { leaving = false; });
  later();
}"""
