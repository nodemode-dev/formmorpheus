import os
import tempfile
from pathlib import Path

import pytest

_SESSION = Path(tempfile.mkdtemp(prefix="formmorpheus-tests-"))
os.environ["FORMMORPHEUS_DATA_DIR"] = str(_SESSION / "data")
os.environ["FORMMORPHEUS_DIST"] = str(_SESSION / "no-dist")
for _name in ("FORMMORPHEUS_LIBRARY_DIR", "FORMMORPHEUS_PORTABLE", "FORMMORPHEUS_WINDOW_KEY_STDOUT"):
    os.environ.pop(_name, None)

LOOPBACK = "http://127.0.0.1:9494"


@pytest.fixture
def data_dir(tmp_path, monkeypatch) -> Path:
    path = tmp_path / "data"
    monkeypatch.setenv("FORMMORPHEUS_DATA_DIR", str(path))
    monkeypatch.delenv("FORMMORPHEUS_LIBRARY_DIR", raising=False)
    monkeypatch.delenv("FORMMORPHEUS_PORTABLE", raising=False)
    path.mkdir(parents=True, exist_ok=True)
    return path


@pytest.fixture(autouse=True)
def ring(monkeypatch) -> dict:
    """An in-memory keyring for the settings seal, so no test reaches the system one."""
    from types import SimpleNamespace

    from app.core import seal

    store: dict = {}
    fake = SimpleNamespace(
        get_password=lambda service, account: store.get((service, account)),
        set_password=lambda service, account, value: store.__setitem__((service, account), value),
    )
    monkeypatch.setattr(seal, "_ring", lambda: fake)
    monkeypatch.setattr(seal, "_CACHE", {"tried": False, "available": False, "key": None})
    return store


@pytest.fixture
def no_ring(monkeypatch) -> None:
    """A computer with no system keyring at all."""
    from types import SimpleNamespace

    from app.core import seal

    def missing(*args):
        raise RuntimeError("no keyring")

    monkeypatch.setattr(seal, "_ring", lambda: SimpleNamespace(get_password=missing, set_password=missing))
    monkeypatch.setattr(seal, "_CACHE", {"tried": False, "available": False, "key": None})


@pytest.fixture
def forgetful_ring(monkeypatch) -> None:
    """A keyring that answers but keeps nothing it is given."""
    from types import SimpleNamespace

    from app.core import seal

    monkeypatch.setattr(seal, "_ring", lambda: SimpleNamespace(get_password=lambda *a: None, set_password=lambda *a: None))
    monkeypatch.setattr(seal, "_CACHE", {"tried": False, "available": False, "key": None})


@pytest.fixture
def window_headers() -> dict:
    from app.core import window_key

    return {window_key.HEADER: window_key.KEY}


@pytest.fixture
def client(data_dir, window_headers):
    from fastapi.testclient import TestClient

    from app.main import app

    return TestClient(app, base_url=LOOPBACK, headers=window_headers)


@pytest.fixture
def anon_client(data_dir):
    from fastapi.testclient import TestClient

    from app.main import app

    return TestClient(app, base_url=LOOPBACK)
