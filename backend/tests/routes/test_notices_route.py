"""GET /api/notices serves THIRD-PARTY-NOTICES.txt for About, Third-party notices, behind the window key."""
import sys

from app.core import config


def test_the_engine_serves_the_third_party_notices(client):
    res = client.get("/api/notices")
    assert res.status_code == 200 and res.headers["content-type"].startswith("text/plain")
    assert res.headers["cache-control"] == "no-store"
    for line in ("python: fastapi ", "npm: mediabunny ", "crate: tauri ", "binary: ffmpeg "):
        assert line in res.text


def test_missing_notices_are_reported_not_invented(client, tmp_path, monkeypatch):
    monkeypatch.setattr(config, "notices_path", lambda: tmp_path / "none.txt")
    res = client.get("/api/notices")
    assert res.status_code == 404 and "not in this build" in res.json()["detail"]


def test_the_notices_need_the_window_key(anon_client):
    assert anon_client.get("/api/notices").status_code == 403


def test_a_frozen_engine_reads_the_notices_from_its_bundle(monkeypatch, tmp_path):
    monkeypatch.setattr(sys, "frozen", True, raising=False)
    monkeypatch.setattr(sys, "_MEIPASS", str(tmp_path), raising=False)
    assert config.notices_path() == tmp_path / "THIRD-PARTY-NOTICES.txt"
    monkeypatch.setattr(sys, "frozen", False)
    assert config.notices_path() == config.REPO_DIR / "THIRD-PARTY-NOTICES.txt"
