"""Client for the person's own Comfy server through the FormBridge pack, contract 1."""
import asyncio
import json
import logging
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
import zipfile
from pathlib import Path

from app.core import config

log = logging.getLogger("formmorpheus")

SERVICE = "FormMorpheus"
KEY_ACCOUNT = "comfy-key"
URL_ENV = "FORMMORPHEUS_COMFY_URL"
SETTING = "comfy_url"
DEFAULT_URL = "http://127.0.0.1:8188"
PREFIX = "/formbridge/v1"
CONTRACT = "1"
CLIENT = f"{config.APP_NAME}/{config.VERSION}"
CLIENT_ID = "fm-" + uuid.uuid4().hex
STATUS_TIMEOUT = 3
LONG_TIMEOUT = 600
MAX_JSON = 16 * 1024 * 1024
MAX_FILE = 4 * 1024 * 1024 * 1024
KEEP_EVENTS = 64
FOLDER_PREFIX = "comfy-"
_LOOPBACK = ("127.0.0.1", "localhost", "::1")
_JOB_ID = re.compile(r"^job_[0-9a-f]{24}$")
_FILE_ID = re.compile(r"^f_[0-9a-f]{32}$")
_WORKFLOW_ID = re.compile(r"^[a-z0-9][a-z0-9_.-]{0,79}$")
_ASSET_ID = re.compile(r"^[A-Za-z0-9_-]{1,80}$")
_SAFE = re.compile(r"[^A-Za-z0-9_.-]+")
MOVIE_EXT = (".mp4", ".mov", ".mkv", ".webm", ".m4v")
STILL_KINDS = ("image", "mask")


class ComfyError(Exception):
    def __init__(self, message: str, status: int = 502, code: str = "", detail=None) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.detail = detail


def _keyring():
    if sys.platform.startswith("linux"):
        import ctypes.util

        if hasattr(ctypes.util, "_findLib_ld"):
            ctypes.util._findLib_ld = lambda name: None
    import keyring

    return keyring


_cache: dict = {}


def _key() -> str | None:
    if "key" not in _cache:
        try:
            _cache["key"] = _keyring().get_password(SERVICE, KEY_ACCOUNT) or None
        except Exception:
            _cache["key"] = None
    return _cache["key"]


def can_store() -> bool:
    if "store" not in _cache:
        try:
            _keyring().get_password(SERVICE, "comfy-probe")
            _cache["store"] = True
        except Exception:
            _cache["store"] = False
    return _cache["store"]


def set_key(key: str) -> None:
    clean = (key or "").strip()
    if not clean:
        raise ComfyError("There is no key to save.", 422)
    _cache.pop("key", None)
    try:
        _keyring().set_password(SERVICE, KEY_ACCOUNT, clean)
    except Exception:
        raise ComfyError("This computer has no safe place to keep a key, so it was not saved.", 503)


def clear_key() -> None:
    _cache.pop("key", None)
    try:
        _keyring().delete_password(SERVICE, KEY_ACCOUNT)
    except Exception:
        pass


def normalize_url(url: str) -> str:
    sorry = ComfyError("That is not a Comfy address. Use one such as http://127.0.0.1:8188.", 422)
    text = (url or "").strip().rstrip("/")
    try:
        parts = urllib.parse.urlsplit(text)
        host = (parts.hostname or "").lower()
        port = parts.port
    except ValueError:
        raise sorry
    if parts.scheme not in ("http", "https") or not host or parts.username or parts.password:
        raise sorry
    if parts.query or parts.fragment or parts.path not in ("", "/"):
        raise sorry
    shown = f"[{host}]" if ":" in host else host
    return f"{parts.scheme}://{shown}" + (f":{port}" if port is not None else "")


def url_source() -> str:
    if os.environ.get(URL_ENV, "").strip():
        return "env"
    return "settings" if str(config.read_settings().get(SETTING) or "").strip() else "default"


def current_url() -> str:
    raw = os.environ.get(URL_ENV, "").strip() or str(config.read_settings().get(SETTING) or "").strip()
    if not raw:
        return DEFAULT_URL
    try:
        return normalize_url(raw)
    except ComfyError:
        return DEFAULT_URL


def save_url(url: str) -> bool:
    clean = normalize_url(url) if (url or "").strip() else DEFAULT_URL
    before = urllib.parse.urlsplit(current_url()).netloc
    config.update_settings(lambda s: {**s, SETTING: clean})
    moved = urllib.parse.urlsplit(clean).netloc != before
    if moved and _key() is not None:
        clear_key()
        return True
    return False


class _SameHost(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        old, new = urllib.parse.urlsplit(req.full_url), urllib.parse.urlsplit(newurl)
        if (old.scheme, old.netloc) != (new.scheme, new.netloc):
            return None
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _opener(base: str) -> urllib.request.OpenerDirector:
    host = (urllib.parse.urlsplit(base).hostname or "").lower()
    handlers: list = [_SameHost()]
    if host in _LOOPBACK:
        handlers.insert(0, urllib.request.ProxyHandler({}))
    return urllib.request.build_opener(*handlers)


def _headers(extra: dict | None = None) -> dict:
    out = {"X-FormBridge-Contract": CONTRACT, "X-FormBridge-Client": CLIENT, "Accept": "application/json"}
    key = _key()
    if key:
        out["Authorization"] = "Bearer " + key
    out.update(extra or {})
    return out


def _error_of(exc: urllib.error.HTTPError) -> ComfyError:
    try:
        body = json.loads(exc.read(MAX_JSON).decode("utf-8", "replace"))
    except Exception:
        body = None
    err = body.get("error") if isinstance(body, dict) else None
    if isinstance(err, dict) and err.get("code"):
        code = str(err.get("code"))
        message = str(err.get("message") or "Comfy refused the request.")
        if code == "comfyui_too_old":
            message = "This Comfy is too old for the FormBridge pack. Update Comfy and try again."
        status = exc.code if exc.code in (400, 403, 404, 409, 413, 422, 503) else 502
        return ComfyError(message, status, code, err.get("detail"))
    if exc.code in (401, 403):
        return ComfyError("Comfy asked for a sign-in that was not accepted. Check the key in Settings, Comfy.", 502, "sign_in")
    if exc.code in (404, 405):
        return ComfyError(missing_pack_message(), 404, "not_installed")
    return ComfyError(f"Comfy answered with error {exc.code}.", 502)


def missing_pack_message() -> str:
    return ("Comfy answered, but the FormBridge pack is not installed there. Install Comfy-FormBridge-Suite "
            "into Comfy's custom_nodes folder and restart Comfy.")


def _unreachable(base: str) -> ComfyError:
    return ComfyError(f"Comfy did not answer at {base}. Check that it is running and that the address is right.", 502, "unreachable")


def _call(method: str, path: str, body=None, timeout: float = STATUS_TIMEOUT, headers: dict | None = None,
          base: str | None = None) -> dict:
    base = base or current_url()
    data = None
    extra = dict(headers or {})
    if isinstance(body, (dict, list)):
        data = json.dumps(body).encode("utf-8")
        extra["Content-Type"] = "application/json"
    elif body is not None:
        data = body
    req = urllib.request.Request(base + PREFIX + path, data=data, headers=_headers(extra), method=method)
    try:
        with _opener(base).open(req, timeout=timeout) as resp:
            raw = resp.read(MAX_JSON + 1)
    except urllib.error.HTTPError as exc:
        raise _error_of(exc)
    except (urllib.error.URLError, OSError):
        raise _unreachable(base)
    if len(raw) > MAX_JSON:
        raise ComfyError("Comfy sent back an answer too large to read.", 502)
    try:
        out = json.loads(raw.decode("utf-8", "replace"))
    except ValueError:
        raise ComfyError("Comfy answered with something that is not FormBridge's reply. Check the address.", 502)
    if not isinstance(out, dict):
        raise ComfyError("Comfy answered with something unreadable.", 502)
    return out


def handshake(base: str | None = None) -> dict:
    base = base or current_url()
    try:
        hs = _call("GET", "/handshake", base=base)
    except ComfyError as exc:
        if exc.code == "not_installed" or exc.status == 404:
            return {"installed": False, "reachable": True, "message": missing_pack_message()}
        return {"installed": False, "reachable": False, "message": str(exc)}
    comfy = hs.get("comfyui") if isinstance(hs.get("comfyui"), dict) else {}
    served = hs.get("contract") if isinstance(hs.get("contract"), list) else []
    out = {"installed": True, "reachable": True, "pack": hs.get("pack"), "contract": served, "comfy": comfy,
           "supported": bool(comfy.get("supported")), "memory_profile": hs.get("memory_profile"),
           "device": hs.get("device"), "limits": hs.get("limits"), "nodes": hs.get("nodes")}
    if 1 not in served:
        out["supported"] = False
        out["message"] = "This FormBridge pack does not speak contract 1. Update Comfy-FormBridge-Suite."
    elif not out["supported"]:
        out["message"] = (f"This Comfy is version {comfy.get('version') or 'unknown'}; the FormBridge pack needs "
                          f"{comfy.get('minimum') or 'a newer one'} or newer. Update Comfy.")
    return out


def _need_ready(base: str) -> dict:
    hs = handshake(base)
    if not hs["installed"]:
        raise ComfyError(hs["message"], 503 if not hs.get("reachable") else 404, "not_installed")
    if not hs["supported"]:
        raise ComfyError(hs["message"], 409, "too_old")
    return hs


def _check_workflow(wid: str) -> str:
    if not _WORKFLOW_ID.match(wid or ""):
        raise ComfyError("That workflow name is not valid.", 400, "bad_request")
    return wid


def readiness(wid: str, base: str | None = None) -> dict:
    return _call("GET", f"/workflows/{_check_workflow(wid)}/readiness", base=base)


def workflow(wid: str, base: str | None = None) -> dict:
    return _call("GET", f"/workflows/{_check_workflow(wid)}", base=base)


def workflows() -> dict:
    base = current_url()
    hs = _need_ready(base)
    listed = _call("GET", "/workflows", base=base).get("workflows")
    items = [w for w in listed if isinstance(w, dict)] if isinstance(listed, list) else []
    for item in items:
        try:
            ready = readiness(str(item.get("id") or ""), base)
            item["ready"] = bool(ready.get("ready"))
            item["readiness"] = ready
        except ComfyError:
            item["ready"] = False
    return {"workflows": items, "memory_profile": hs.get("memory_profile")}


_events: dict[str, dict] = {}
_follow: dict = {"task": None, "base": None, "last": 0.0}


def _remember(job: str, kind: str, data: dict) -> None:
    entry = _events.setdefault(job, {})
    entry[kind] = data
    entry["at"] = time.time()
    if len(_events) > KEEP_EVENTS:
        for old in sorted(_events, key=lambda k: _events[k].get("at", 0))[: len(_events) - KEEP_EVENTS]:
            _events.pop(old, None)


def _ws_url(base: str) -> str:
    parts = urllib.parse.urlsplit(base)
    scheme = "wss" if parts.scheme == "https" else "ws"
    return f"{scheme}://{parts.netloc}/ws?clientId={CLIENT_ID}"


async def _follower(base: str) -> None:
    from websockets.asyncio.client import connect

    key = _key()
    headers = {"X-FormBridge-Client": CLIENT}
    if key:
        headers["Authorization"] = "Bearer " + key
    loopback = (urllib.parse.urlsplit(base).hostname or "").lower() in _LOOPBACK
    while time.time() - _follow["last"] < 300:
        try:
            async with connect(_ws_url(base), additional_headers=headers, max_size=8 * 1024 * 1024,
                               open_timeout=STATUS_TIMEOUT, proxy=None if loopback else True) as ws:
                async for message in ws:
                    if not isinstance(message, str):
                        continue
                    try:
                        msg = json.loads(message)
                    except ValueError:
                        continue
                    kind = msg.get("type") if isinstance(msg, dict) else None
                    data = msg.get("data") if isinstance(msg, dict) else None
                    if kind in ("formbridge.progress", "formbridge.preview", "formbridge.state") and isinstance(data, dict):
                        job = str(data.get("job") or "")
                        if _JOB_ID.match(job):
                            _remember(job, kind.split(".", 1)[1], data)
                    if time.time() - _follow["last"] > 300:
                        return
        except asyncio.CancelledError:
            raise
        except Exception:
            pass
        await asyncio.sleep(2)


def follow(base: str) -> None:
    _follow["last"] = time.time()
    task = _follow["task"]
    if task is not None and not task.done() and _follow["base"] == base:
        return
    if task is not None and not task.done():
        task.cancel()
    _follow["base"] = base
    _follow["task"] = asyncio.get_running_loop().create_task(_follower(base))


def stop_follow() -> None:
    task = _follow["task"]
    if task is not None and not task.done():
        task.cancel()


def job_folder(name: str) -> Path:
    path = config.jobs_dir() / (FOLDER_PREFIX + name)
    path.mkdir(parents=True, exist_ok=True)
    return path


def new_upload_folder() -> Path:
    return job_folder("up-" + uuid.uuid4().hex)


def safe_name(name: str, fallback: str) -> str:
    base = _SAFE.sub("-", Path(name or "").name).strip(".-")[:100]
    return base or fallback


def _sniff_ext(path: Path) -> str:
    with open(path, "rb") as f:
        head = f.read(16)
    if head[:8] == b"\x89PNG\r\n\x1a\n":
        return ".png"
    if head[:3] == b"\xff\xd8\xff":
        return ".jpg"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return ".webp"
    if head[:4] in (b"II*\x00", b"MM\x00*"):
        return ".tif"
    if head[:4] == b"\x76\x2f\x31\x01":
        return ".exr"
    if head[4:8] == b"ftyp":
        return ".mov" if head[8:10] == b"qt" else ".mp4"
    if head[:4] == b"\x1a\x45\xdf\xa3":
        return ".webm"
    return ""


def upload_input(kind: str, files: list[Path], base: str, fps: float | None = None) -> dict:
    boundary = "fmcomfy" + uuid.uuid4().hex
    pieces: list = [f'--{boundary}\r\nContent-Disposition: form-data; name="kind"\r\n\r\n{kind}\r\n'.encode("utf-8")]
    if fps:
        pieces.append(f'--{boundary}\r\nContent-Disposition: form-data; name="fps"\r\n\r\n{float(fps)!r}\r\n'.encode("utf-8"))
    for path in files:
        pieces.append(f'--{boundary}\r\nContent-Disposition: form-data; name="files"; filename="{path.name}"\r\n'
                      f"Content-Type: application/octet-stream\r\n\r\n".encode("utf-8"))
        pieces.append(path)
        pieces.append(b"\r\n")
    pieces.append(f"--{boundary}--\r\n".encode("utf-8"))
    size = sum(p.stat().st_size if isinstance(p, Path) else len(p) for p in pieces)

    def stream():
        for p in pieces:
            if isinstance(p, Path):
                with open(p, "rb") as src:
                    while chunk := src.read(1024 * 1024):
                        yield chunk
            else:
                yield p

    answer = _call("POST", "/inputs", body=stream(), timeout=LONG_TIMEOUT, base=base,
                   headers={"Content-Type": f"multipart/form-data; boundary={boundary}", "Content-Length": str(size)})
    found = answer.get("input")
    if not isinstance(found, dict) or not found.get("id"):
        raise ComfyError("Comfy did not take the uploaded picture.", 502)
    return found


def _kind_for(slot_type: str, files: list[Path]) -> str:
    if slot_type in STILL_KINDS:
        return "still"
    if slot_type == "frames":
        return "sequence"
    if slot_type == "movie":
        return "movie"
    if len(files) == 1 and files[0].suffix.lower() in MOVIE_EXT:
        return "movie"
    return "sequence"


def _named(files: list[Path]) -> list[Path]:
    out = []
    for path in files:
        if not path.suffix:
            ext = _sniff_ext(path)
            if ext:
                renamed = path.with_name(path.name + ext)
                path.rename(renamed)
                path = renamed
        out.append(path)
    return out


def extract_source(slot: str, slot_type: str, spec: dict, folder: Path) -> list[Path]:
    from app.routers.library import project_path
    from app.services import ffmpeg as ff

    movie = str(spec.get("movie") or "")
    asset = str(spec.get("asset") or "")
    if not movie or not _ASSET_ID.match(asset):
        raise ComfyError(f"The source for {slot} names no movie and asset.", 400, "bad_request")
    try:
        path = project_path(movie)
    except Exception:
        raise ComfyError("That movie name cannot be used.", 400, "bad_request")
    if not path.is_file():
        raise ComfyError("That movie is not in the library.", 404, "not_found")
    dest = folder / f"src-{safe_name(slot, 'slot')}"
    dest.mkdir(exist_ok=True)
    raw = dest / "source"
    try:
        with zipfile.ZipFile(path) as zin, zin.open(f"assets/{asset}") as src, open(raw, "wb") as out:
            shutil.copyfileobj(src, out, 1024 * 1024)
    except KeyError:
        raise ComfyError("That picture or video is not in the movie.", 404, "not_found")
    except (OSError, zipfile.BadZipFile):
        raise ComfyError("The movie could not be read.", 409)
    raw = _named([raw])[0]
    if slot_type == "movie" or (slot_type == "video" and raw.suffix in MOVIE_EXT and not spec.get("frames")):
        return [raw]
    info = ff.probe()
    if info is None:
        raise ComfyError("Taking frames from a video needs ffmpeg. Add it in Preferences, Video Tools.", 409)
    try:
        start = max(0.0, float(spec.get("start") or 0))
        count = 1 if slot_type in STILL_KINDS else max(1, min(int(spec.get("frames") or 0) or 2000, 10000))
        fps = float(spec["fps"]) if spec.get("fps") else None
    except (TypeError, ValueError, OverflowError):
        raise ComfyError(f"The source for {slot} has a start, frame count or rate that is not a number.", 400, "bad_request")
    frames = dest / "frames"
    frames.mkdir(exist_ok=True)
    args = [info.path, "-hide_banner", "-nostdin", "-loglevel", "error", "-protocol_whitelist", "file",
            "-ss", f"{start:.6f}", "-i", str(raw), "-frames:v", str(count)]
    if fps and slot_type not in STILL_KINDS:
        args += ["-vf", f"fps={max(1.0, min(fps, 240.0)):.6f}"]
    args += ["-y", str(frames / "frame_%05d.png")]
    try:
        done = subprocess.run(args, capture_output=True, timeout=LONG_TIMEOUT, check=False)
    except (OSError, subprocess.SubprocessError):
        raise ComfyError("ffmpeg could not take the frames.", 500)
    out = sorted(frames.glob("frame_*.png"))
    if done.returncode != 0 or not out:
        raise ComfyError("ffmpeg could not take frames from that video.", 409)
    return out


def start_job(wid: str, slots: dict, media: dict[str, list[Path]], sources: dict, folder: Path, reuse: bool) -> dict:
    base = current_url()
    _need_ready(base)
    entry = workflow(wid, base)
    types = {str(s.get("name")): str(s.get("type")) for s in entry.get("slots", []) if isinstance(s, dict)}
    values = dict(slots)
    for slot, spec in sources.items():
        if slot not in types or not isinstance(spec, dict):
            raise ComfyError(f"The workflow has no picture slot named {slot}.", 400, "bad_slot")
        media[slot] = extract_source(slot, types[slot], spec, folder)
    for slot, files in media.items():
        kind = types.get(slot)
        if kind is None:
            raise ComfyError(f"The workflow has no picture slot named {slot}.", 400, "bad_slot")
        files = _named(files)
        if kind == "keyframes":
            at = values.get(slot)
            frames = at if isinstance(at, list) and len(at) == len(files) else list(range(0, 8 * len(files), 8))
            try:
                numbers = [int(f if not isinstance(f, dict) else f.get("frame", 0)) for f in frames]
            except (TypeError, ValueError, OverflowError):
                raise ComfyError(f"The keyframes of {slot} must be frame numbers.", 400, "bad_slot")
            if any(n < 0 or n % 8 for n in numbers):
                raise ComfyError(f"The keyframes of {slot} must sit on frames 0, 8, 16 and so on.", 400, "bad_slot")
            values[slot] = [{"frame": n, "input": upload_input("still", [p], base)["id"]} for n, p in zip(numbers, files)]
            continue
        upload_kind = _kind_for(kind, files)
        if upload_kind == "still" and len(files) != 1:
            raise ComfyError(f"The slot {slot} takes one picture.", 400, "bad_slot")
        values[slot] = upload_input(upload_kind, files, base)["id"]
    body = {"workflow": wid, "slots": values, "client_id": CLIENT_ID, "reuse": bool(reuse)}
    answer = _call("POST", "/jobs", body=body, timeout=60, base=base)
    job = answer.get("job")
    if not isinstance(job, dict):
        raise ComfyError("Comfy did not start the job.", 502)
    return job


def _check_job(job_id: str) -> str:
    if not _JOB_ID.match(job_id or ""):
        raise ComfyError("That job id is not valid.", 400, "bad_request")
    return job_id


def job_status(job_id: str) -> dict:
    job = _call("GET", f"/jobs/{_check_job(job_id)}").get("job")
    if not isinstance(job, dict):
        raise ComfyError("Comfy answered without the job.", 502)
    seen = _events.get(job_id, {})
    out: dict = {"job": job}
    if job.get("state") == "running" and isinstance(seen.get("progress"), dict):
        p = seen["progress"]
        job["progress"] = {"value": p.get("value"), "max": p.get("max"), "node": p.get("node")}
    preview = seen.get("preview")
    if job.get("state") in ("queued", "running") and isinstance(preview, dict) and preview.get("image"):
        mime = str(preview.get("mime") or "image/jpeg")
        out["preview"] = {"step": preview.get("step"), "steps": preview.get("steps"),
                          "image": f"data:{mime};base64,{preview['image']}"}
    if job.get("state") in ("done", "failed", "cancelled"):
        _events.pop(job_id, None)
    return out


def cancel_job(job_id: str) -> dict:
    job = _call("POST", f"/jobs/{_check_job(job_id)}/cancel", body={}).get("job")
    _events.pop(job_id, None)
    return {"job": job}


def result_files(job: dict) -> list[dict]:
    out = []
    for output in job.get("outputs") or []:
        if not isinstance(output, dict):
            continue
        for f in output.get("files") or []:
            if isinstance(f, dict) and _FILE_ID.match(str(f.get("file_id") or "")):
                out.append({**f, "output": output.get("name"), "kind": output.get("kind")})
    return out


def fetch_file(job_id: str, n: int) -> tuple[Path, str]:
    job = _call("GET", f"/jobs/{_check_job(job_id)}").get("job") or {}
    if job.get("state") != "done":
        raise ComfyError("That job has not finished yet.", 409, "not_ready")
    files = result_files(job)
    if n < 0 or n >= len(files):
        raise ComfyError("That job has no such result file.", 404, "not_found")
    item = files[n]
    folder = job_folder(job_id)
    dest = folder / f"{n:05d}-{safe_name(str(item.get('name') or ''), 'result')}"
    meta = folder / (dest.name + ".type")
    if dest.is_file() and meta.is_file():
        os.utime(folder)
        return dest, meta.read_text("utf-8") or "application/octet-stream"
    base = current_url()
    req = urllib.request.Request(f"{base}{PREFIX}/files/{item['file_id']}", headers=_headers({"Accept": "*/*"}))
    part = dest.with_name(dest.name + ".part")
    try:
        with _opener(base).open(req, timeout=LONG_TIMEOUT) as resp, open(part, "wb") as out:
            ctype = resp.headers.get("Content-Type", "") or "application/octet-stream"
            size = 0
            while True:
                chunk = resp.read(1024 * 1024)
                if not chunk:
                    break
                size += len(chunk)
                if size > MAX_FILE:
                    raise ComfyError("The result file is larger than 4 GB, so it was dropped.", 502)
                out.write(chunk)
    except urllib.error.HTTPError as exc:
        part.unlink(missing_ok=True)
        raise _error_of(exc)
    except (urllib.error.URLError, OSError):
        part.unlink(missing_ok=True)
        raise _unreachable(base)
    except ComfyError:
        part.unlink(missing_ok=True)
        raise
    os.replace(part, dest)
    meta.write_text(ctype.split(";")[0].strip(), "utf-8")
    return dest, ctype.split(";")[0].strip()
