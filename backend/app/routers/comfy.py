"""Comfy at /api/comfy: generation through the person's own Comfy server and its FormBridge pack.

Every call to Comfy runs in a thread (services/comfy_bridge.py). Uploaded plate frames are streamed into a job folder
under config.jobs_dir(), so the existing export-job sweep removes what is left behind. Desktop only: the iPad engine
does not serve these routes."""
import asyncio
import json
import re
import shutil
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from app.services import comfy_bridge as cb

router = APIRouter(tags=["comfy"])

MAX_FIELD = 1024 * 1024
MAX_UPLOAD = 8 * 1024 * 1024 * 1024
MAX_PARTS = 20000
_SLOT = re.compile(r"^[A-Za-z0-9_.-]{1,64}$")
_DISPO = re.compile(r'(\w+)="([^"]*)"')


class ServerBody(BaseModel):
    url: str = Field(default="", max_length=300)


class KeyBody(BaseModel):
    key: str = Field(min_length=1, max_length=2000)


def _fail(exc: cb.ComfyError) -> HTTPException:
    detail: dict = {"message": str(exc)}
    if exc.code:
        detail["code"] = exc.code
    if exc.detail is not None:
        detail["detail"] = exc.detail
    return HTTPException(exc.status, detail)


async def _run(fn, *args):
    try:
        return await asyncio.to_thread(fn, *args)
    except cb.ComfyError as exc:
        raise _fail(exc)


def _status() -> dict:
    url = cb.current_url()
    return {"url": url, "source": cb.url_source(), "default": cb.DEFAULT_URL, "hasKey": cb._key() is not None,
            "canStore": cb.can_store(), "client": cb.CLIENT, "handshake": cb.handshake(url)}


@router.get("/status")
async def status() -> dict:
    return await _run(_status)


@router.put("/server")
async def server(body: ServerBody) -> dict:
    await _run(cb.save_url, body.url)
    return await _run(_status)


@router.put("/key")
async def put_key(body: KeyBody) -> dict:
    await _run(cb.set_key, body.key)
    return {"hasKey": True}


@router.delete("/key")
async def delete_key() -> dict:
    await _run(cb.clear_key)
    return {"hasKey": False}


@router.get("/workflows")
async def workflows() -> dict:
    return await _run(cb.workflows)


@router.get("/workflows/{wid}/readiness")
async def readiness(wid: str) -> dict:
    return await _run(cb.readiness, wid)


# ---- multipart, streamed to disk (the engine has no multipart library) ----

async def _read_multipart(request: Request, folder: Path) -> tuple[dict[str, str], dict[str, list[Path]]]:
    ctype = request.headers.get("content-type", "")
    m = re.search(r'boundary="?([^";]+)"?', ctype)
    if not ctype.lower().startswith("multipart/form-data") or not m:
        raise HTTPException(400, {"message": "Send the run as a multipart form."})
    sep = b"\r\n--" + m.group(1).encode("latin-1")
    fields: dict[str, str] = {}
    media: dict[str, list[Path]] = {}
    buf = b"\r\n"
    total = 0
    state = "preamble"
    name = ""
    sink = None
    value = bytearray()
    parts = 0

    def finish() -> None:
        nonlocal sink, value
        if sink is not None:
            sink.close()
            sink = None
        elif state == "body":
            fields[name] = value.decode("utf-8", "replace")
        value = bytearray()

    def start(head: bytes) -> None:
        nonlocal name, sink, parts
        parts += 1
        if parts > MAX_PARTS:
            raise HTTPException(413, {"message": "Too many files in one run."})
        dispo = ""
        for line in head.decode("utf-8", "replace").split("\r\n"):
            if line.lower().startswith("content-disposition:"):
                dispo = line
        attrs = dict(_DISPO.findall(dispo))
        name = attrs.get("name", "")
        if "filename" in attrs:
            if not _SLOT.match(name):
                raise HTTPException(400, {"message": "A file is named for a slot that cannot exist."})
            files = media.setdefault(name, [])
            slot_dir = folder / name
            slot_dir.mkdir(exist_ok=True)
            path = slot_dir / f"{len(files):05d}-{cb.safe_name(attrs['filename'], 'file')}"
            files.append(path)
            sink = open(path, "wb")

    try:
        async for chunk in request.stream():
            total += len(chunk)
            if total > MAX_UPLOAD:
                raise HTTPException(413, {"message": "The run is larger than 8 GB."})
            buf += chunk
            while True:
                if state in ("preamble", "body"):
                    at = buf.find(sep)
                    if at < 0:
                        keep = len(sep) + 4
                        if state == "body" and len(buf) > keep:
                            data, buf = buf[:-keep], buf[-keep:]
                            if sink is not None:
                                sink.write(data)
                            else:
                                value.extend(data)
                                if len(value) > MAX_FIELD:
                                    raise HTTPException(413, {"message": "A form field is too large."})
                        break
                    if state == "body":
                        if sink is not None:
                            sink.write(buf[:at])
                        else:
                            value.extend(buf[:at])
                        finish()
                    buf = buf[at + len(sep):]
                    state = "after"
                if state == "after":
                    if len(buf) < 2:
                        break
                    if buf[:2] == b"--":
                        state = "end"
                        break
                    buf = buf[2:]
                    state = "head"
                if state == "head":
                    at = buf.find(b"\r\n\r\n")
                    if at < 0:
                        if len(buf) > 16384:
                            raise HTTPException(400, {"message": "The form could not be read."})
                        break
                    start(buf[:at])
                    buf = buf[at + 4:]
                    state = "body"
                if state == "end":
                    break
            if state == "end":
                break
    finally:
        if sink is not None:
            sink.close()
    if state != "end":
        raise HTTPException(400, {"message": "The form ended early."})
    return fields, media


@router.post("/run", status_code=201)
async def run(request: Request) -> dict:
    folder = cb.new_upload_folder()
    try:
        fields, media = await _read_multipart(request, folder)
        wid = fields.get("workflow", "").strip()
        try:
            slots = json.loads(fields.get("slots") or "{}")
            sources = json.loads(fields.get("sources") or "{}")
        except ValueError:
            raise HTTPException(400, {"message": "The slot values are not valid JSON."})
        if not isinstance(slots, dict) or not isinstance(sources, dict):
            raise HTTPException(400, {"message": "The slot values must be an object."})
        reuse = fields.get("reuse", "true").strip().lower() != "false"
        job = await _run(cb.start_job, wid, slots, media, sources, folder, reuse)
    finally:
        shutil.rmtree(folder, ignore_errors=True)
    cb.follow(cb.current_url())
    return {"job": job}


@router.get("/jobs/{job_id}")
async def job(job_id: str) -> dict:
    out = await _run(cb.job_status, job_id)
    if out["job"].get("state") in ("queued", "running"):
        cb.follow(cb.current_url())
    return out


@router.get("/jobs/{job_id}/files/{n}")
async def job_file(job_id: str, n: int) -> FileResponse:
    path, ctype = await _run(cb.fetch_file, job_id, n)
    return FileResponse(path, media_type=ctype, filename=path.name.split("-", 1)[-1])


@router.post("/jobs/{job_id}/cancel")
async def cancel(job_id: str) -> dict:
    return await _run(cb.cancel_job, job_id)
