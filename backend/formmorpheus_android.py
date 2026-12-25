"""The engine inside FormMorpheus for Android: Chaquopy imports this module and calls start() from Engine.kt.

The key store is configured first, with the data key the Android Keystore unwrapped (FormSecretKey.load in Kotlin), so
no key file is ever written on the device. The engine then serves on a loopback port, the last start's when it is free,
in a thread of the app's own process, with its data in the app's private storage, and start() answers its address and
the window key."""
import logging
import os
import threading
import time
from pathlib import Path

START_LIMIT = 90.0
_HELD: dict = {}


def _environment(home: str, data: Path, dist: str, notices: str, port: int) -> None:
    os.environ["HOME"] = home
    os.environ["FORMMORPHEUS_DATA_DIR"] = str(data)
    os.environ["FORMMORPHEUS_PORT"] = str(port)
    os.environ["FORMMORPHEUS_PLATFORM"] = "android"
    os.environ["FORMMORPHEUS_DESKTOP"] = "1"
    os.environ["FORMMORPHEUS_WINDOW_KEY_STDOUT"] = "1"
    if dist and os.path.isfile(os.path.join(dist, "index.html")):
        os.environ["FORMMORPHEUS_DIST"] = dist
    if notices and os.path.isfile(notices):
        os.environ["FORMMORPHEUS_NOTICES"] = notices


def start(home: str, key) -> str:
    if alive():
        return _HELD["address"]
    here = Path(__file__).resolve().parent
    data = Path(home) / "Formmorpheus"
    data.mkdir(parents=True, exist_ok=True)

    # app.core.config reads the environment when it is first imported; runtime does not import it
    from app.core import runtime

    port = runtime.steady_port(data)
    _environment(home, data, str(here / "formmorpheus_dist"), str(here / "THIRD-PARTY-NOTICES.txt"), port)

    from app.core import form_secrets

    form_secrets.configure("formmorpheus", data, android_key=bytes(key))

    import uvicorn

    from app.core import config

    try:
        runtime.start_logging(config.data_dir())
    except OSError:
        pass
    log = logging.getLogger("formmorpheus")
    from app.core import window_key
    from app.main import app

    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port, loop="asyncio", http="h11", ws="wsproto",
                                           lifespan="on", log_level="info", access_log=False))
    failure: list[BaseException] = []

    def serve() -> None:
        try:
            server.run()
        except BaseException as err:
            failure.append(err)
            log.exception("the engine stopped on an error")

    thread = threading.Thread(target=serve, name="formmorpheus-engine", daemon=True)
    thread.start()
    deadline = time.monotonic() + START_LIMIT
    while not server.started:
        if failure or not thread.is_alive():
            raise RuntimeError(f"the engine stopped before it served: {failure[0] if failure else 'no reason given'}")
        if time.monotonic() > deadline:
            raise RuntimeError(f"the engine did not start within {int(START_LIMIT)} seconds")
        time.sleep(0.05)
    log.info("android engine serving on 127.0.0.1:%s with data in %s", port, data)
    _HELD.update(server=server, thread=thread, data=data, address=f"http://127.0.0.1:{port}\n{window_key.KEY}")
    return _HELD["address"]


def window_script() -> str:
    """The script the shell adds before the page's first one, fresh for each new web view: an old one would put old
    settings back."""
    if not _HELD.get("address"):
        return ""
    from app.services import window_store

    return window_store.script(_HELD["data"], _HELD["address"].split("\n", 1)[0])


def alive() -> bool:
    thread = _HELD.get("thread")
    return bool(thread is not None and thread.is_alive() and _HELD.get("address"))


def stop() -> None:
    server = _HELD.get("server")
    if server is not None:
        server.should_exit = True
    wait()


def wait() -> None:
    thread = _HELD.get("thread")
    if thread is not None:
        thread.join()
    _HELD.pop("address", None)
