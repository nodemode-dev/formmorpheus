import asyncio
import json

from fastapi import APIRouter, HTTPException, Request

from app.core import config
from app.services import window_store

router = APIRouter(prefix="/api/window", tags=["window"])


def _changes(body) -> tuple[str, int, list]:
    page, number, changes = body["page"], body["number"], body["changes"]
    if not isinstance(page, str) or len(page) > 80 or type(number) is not int or not isinstance(changes, list):
        raise ValueError("not a window store")
    for name, value in changes:
        if not isinstance(name, str) or not (value is None or isinstance(value, str)):
            raise ValueError("not a window store entry")
    return page, number, changes


@router.put("/store")
async def keep_store(request: Request) -> dict:
    if not config.ANDROID:
        raise HTTPException(404, "Not Found")
    raw = bytearray()
    async for chunk in request.stream():
        raw += chunk
        if len(raw) > window_store.BODY_MAX:
            raise HTTPException(413, "The window's settings are too large to keep.")
    try:
        page, number, changes = _changes(json.loads(bytes(raw)))
    except (ValueError, KeyError, TypeError) as err:
        raise HTTPException(400, "These are not the window's settings.") from err
    try:
        await asyncio.to_thread(window_store.save, config.data_dir(), f"http://{request.headers.get('host', '')}", page, number, changes)
    except OSError as err:
        raise HTTPException(500, "The window's settings could not be written.") from err
    return {"ok": True}
