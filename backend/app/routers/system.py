import os
import shutil
import sys
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse, PlainTextResponse
from pydantic import BaseModel

from app.core import config

router = APIRouter()

# Folders a library must never live in: the system's own.
_BLOCKED = ("/etc", "/proc", "/sys", "/dev", "/boot", "/bin", "/sbin", "/lib", "/lib64", "/usr", "/run", "/System", "/Library", "/private/etc",
            "c:/windows", "c:/program files", "c:/program files (x86)", "c:/programdata")


def _icloud() -> Path | None:
    drive = Path.home() / "Library" / "Mobile Documents" / "com~apple~CloudDocs"
    return drive if drive.is_dir() else None


def _safe_folder(raw: str, create: bool = True) -> Path:
    raw = raw.strip()
    if not raw or len(raw) > 1000 or "\x00" in raw:
        raise HTTPException(400, "That folder cannot be used.")
    path = Path(raw).expanduser()
    if not path.is_absolute():
        raise HTTPException(400, "Give the full path of the folder.")
    path = path.resolve()
    shown = path.as_posix().lower()
    if len(path.parts) < 2 or any(shown == b.lower() or shown.startswith(b.lower() + "/") for b in _BLOCKED):
        raise HTTPException(400, "That folder belongs to the system. Choose one of your own.")
    data = config.data_dir().resolve()
    for sub in ("Exports", "Jobs", "Recently Deleted", "Recovery"):
        inner = data / sub
        if path == inner or inner in path.parents:
            raise HTTPException(400, "That folder is used for something else.")
    if path.exists() and not path.is_dir():
        raise HTTPException(400, "That path is a file, not a folder.")
    if not create and not path.is_dir():
        raise HTTPException(400, "That folder does not exist.")
    try:
        path.mkdir(parents=True, exist_ok=True)
        probe = path / f".fm-write-test-{os.getpid()}"
        probe.write_bytes(b"")
        probe.unlink()
    except OSError:
        raise HTTPException(400, "FormMorpheus cannot write to that folder.")
    return path


@router.get("/system/library")
def library_info() -> dict:
    icloud = _icloud()
    return {
        "dir": str(config.library_dir()),
        "default": str(config.default_library_dir()),
        "source": config.library_source(),
        "icloud": str(icloud / "formmorpheus") if icloud else None,
    }


class LibraryBody(BaseModel):
    dir: str | None = None
    copyMovies: bool = False


@router.post("/system/library")
def set_library(body: LibraryBody) -> dict:
    if config.library_source() == "override":
        raise HTTPException(409, "The library folder is set by FORMMORPHEUS_LIBRARY_DIR, so it cannot be changed here.")
    old = config.library_dir()
    if body.dir is None or not body.dir.strip():
        chosen = None
        target = config.default_library_dir()
        target.mkdir(parents=True, exist_ok=True)
    else:
        target = _safe_folder(body.dir)
        chosen = str(target)
    copied = 0
    if body.copyMovies and target.resolve() != old.resolve():
        # Top-level movies and order file, the legacy stacks file, then each stack folder (movies + hidden order file).
        # Copies, never moves: the old library stays as it was. Nothing is overwritten.
        def _copy(src: Path, dst: Path) -> int:
            if src.is_file() and not dst.exists():
                shutil.copy2(src, dst)
                return int(src.suffix == config.PROJECT_EXT)
            return 0

        for src in list(old.glob(f"*{config.PROJECT_EXT}")) + [old / ".stacks.json", old / ".order.json"]:
            copied += _copy(src, target / src.name)
        for d in sorted(p for p in old.iterdir() if p.is_dir() and not p.name.startswith(".")):
            if d.resolve() == target.resolve() or d.resolve() in target.resolve().parents:
                continue   # the new library sits inside a stack folder: do not copy into itself
            if not any(d.glob(f"*{config.PROJECT_EXT}")):
                continue
            sub = target / d.name
            sub.mkdir(exist_ok=True)
            for src in list(d.glob(f"*{config.PROJECT_EXT}")) + [d / ".order.json"]:
                copied += _copy(src, sub / src.name)
    # read again after the copy: a choice made in Preferences while it ran is kept
    rest = lambda s: {k: v for k, v in s.items() if k != "libraryDir"}
    config.update_settings(lambda s: rest(s) if chosen is None else {**rest(s), "libraryDir": chosen})
    return {"dir": str(config.library_dir()), "copied": copied, "source": config.library_source()}


@router.get("/health")
def health() -> dict:
    return {"ok": True, "app": config.APP_NAME, "version": config.VERSION}


NOTICES_CAP = 16 * 1024 * 1024


@router.get("/system/outbox")
def outbox() -> dict:
    """Android: the folder an export is written to before the app hands it to Android's save sheet or Send."""
    if not config.ANDROID:
        raise HTTPException(404, "There is no outbox on this system.")
    folder = config.data_dir() / "Outbox"
    folder.mkdir(parents=True, exist_ok=True)
    return {"dir": str(folder)}


@router.get("/system/inbox")
def inbox(path: str) -> FileResponse:
    """Android: a file another app handed to FormMorpheus, copied by the app into the inbox; nothing outside it."""
    if not config.ANDROID:
        raise HTTPException(404, "There is no inbox on this system.")
    folder = (config.data_dir() / "Inbox").resolve()
    target = Path(path).resolve()
    if folder not in target.parents or not target.is_file():
        raise HTTPException(404, "No such file in the inbox.")
    return FileResponse(target, media_type="application/octet-stream", headers={"Cache-Control": "no-store"})


@router.get("/notices", response_class=PlainTextResponse)
def notices() -> PlainTextResponse:
    """THIRD-PARTY-NOTICES.txt for About, Third-party notices; 404 when a build does not carry it."""
    try:
        with open(config.notices_path(), encoding="utf-8") as handle:
            text = handle.read(NOTICES_CAP + 1)
    except OSError:
        raise HTTPException(404, "The third-party notices are not in this build.") from None
    if len(text) > NOTICES_CAP:
        raise HTTPException(500, "The third-party notices file is larger than expected.")
    return PlainTextResponse(text, headers={"Cache-Control": "no-store"})


@router.get("/capabilities")
def capabilities() -> dict:
    return {
        "app": config.APP_NAME,
        "version": config.VERSION,
        "platform": sys.platform,
        "desktop": os.environ.get("FORMMORPHEUS_DESKTOP") == "1",
        "dataDir": str(config.data_dir()),
        "dataDirSource": config.data_dir_source(),
        "libraryDir": str(config.library_dir()),
        "projectExt": config.PROJECT_EXT,
    }
