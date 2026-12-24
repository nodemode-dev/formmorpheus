import json
import logging
import os
import socket
import sys
from logging.handlers import RotatingFileHandler
from pathlib import Path

from app.core import startup

LOG_NAME = "formmorpheus-engine.log"
LOG_FOLDER = "Logs"
LOG_BYTES = 1_048_576
LOG_KEEP = 3
PORT_NAME = "window-port.txt"
HANDLER = "formmorpheus-file"
LOGGERS = ("formmorpheus", "uvicorn")
FORMAT = "%(asctime)s %(levelname)s %(name)s %(message)s"


AlreadyRunning = startup.Busy


def start_logging(data: Path) -> Path:
    folder = data / LOG_FOLDER
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / LOG_NAME
    for held in logging.getLogger("formmorpheus").handlers:
        if held.get_name() == HANDLER and getattr(held, "baseFilename", "") == os.path.abspath(path):
            for name in LOGGERS:
                if held not in logging.getLogger(name).handlers:
                    logging.getLogger(name).addHandler(held)
            return path
    stop_logging()
    handler = RotatingFileHandler(path, maxBytes=LOG_BYTES, backupCount=LOG_KEEP, encoding="utf-8")
    handler.setFormatter(logging.Formatter(FORMAT))
    handler.set_name(HANDLER)
    for name in LOGGERS:
        logger = logging.getLogger(name)
        logger.addHandler(handler)
        if name == "formmorpheus":
            logger.setLevel(logging.INFO)
    logging.getLogger("formmorpheus").info("engine started, pid %s, data folder %s", os.getpid(), data)
    return path


def stop_logging() -> None:
    for name in LOGGERS:
        logger = logging.getLogger(name)
        for handler in list(logger.handlers):
            if handler.get_name() == HANDLER:
                logger.removeHandler(handler)
                handler.close()


def free_port(port: int = 0) -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
        if port and sys.platform != "win32":
            # without it a quick restart finds its own last port busy
            probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        probe.bind(("127.0.0.1", port))
        return probe.getsockname()[1]


def steady_port(data: Path) -> int:
    """The port of the last start when it is free, else a new one, kept for the next start: a web view keeps its
    localStorage and IndexedDB by origin, and the port is part of it."""
    kept = data / PORT_NAME
    try:
        port = int(kept.read_text(encoding="utf-8"))
        if 1024 <= port <= 65535:
            return free_port(port)
    except (OSError, ValueError):
        pass
    port = free_port()
    try:
        kept.write_text(str(port), encoding="utf-8")
    except OSError:
        pass
    return port


def claim(data: Path) -> Path:
    lock, replaced = startup.claim(data, startup.shell_pid())
    if replaced:
        logging.getLogger("formmorpheus").warning("an engine left running without its app was stopped (process %s)", replaced)
    return lock


def release(data: Path) -> None:
    path = data / startup.LOCK_NAME
    try:
        if int(json.loads(path.read_text(encoding="utf-8")).get("pid", 0)) == os.getpid():
            path.unlink()
    except (OSError, ValueError, AttributeError, TypeError):
        pass
