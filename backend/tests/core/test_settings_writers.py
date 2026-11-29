import shutil
import threading

from app.core import config, seal
from app.routers import system
from app.services import agent_access


def test_concurrent_setting_changes_all_land(data_dir):
    def bump(i: int) -> None:
        for _ in range(20):
            config.update_settings(lambda s: {**s, f"k{i}": s.get(f"k{i}", 0) + 1})

    threads = [threading.Thread(target=bump, args=(i,)) for i in range(6)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert config.read_settings() == {f"k{i}": 20 for i in range(6)}
    assert [p.name for p in data_dir.iterdir()] == ["settings.json"]


def test_a_failed_settings_write_leaves_no_part_file(data_dir, monkeypatch):
    def refuse(src, dst):
        raise OSError("disk full")

    monkeypatch.setattr(config.os, "replace", refuse)
    try:
        config.write_settings({"a": 1})
    except OSError:
        pass
    assert list(data_dir.iterdir()) == []


def test_an_agent_choice_made_while_the_library_is_copied_is_kept(client, data_dir, tmp_path, monkeypatch):
    monkeypatch.setattr(seal, "sign", lambda merged: dict(merged))
    old = config.library_dir()
    (old / "Film.fmo").write_bytes(b"PK\x03\x04")
    real_copy = shutil.copy2

    def copy_then_choose(src, dst, *a, **k):
        agent_access.set_choice("blocked")
        return real_copy(src, dst, *a, **k)

    monkeypatch.setattr(system.shutil, "copy2", copy_then_choose)
    target = tmp_path / "NewLibrary"
    reply = client.post("/api/system/library", json={"dir": str(target), "copyMovies": True})
    assert reply.status_code == 200
    assert reply.json()["copied"] == 1
    stored = config.read_settings()
    assert stored["agentsBlocked"] is True
    assert stored["libraryDir"] in (str(target), str(target.resolve()))


def test_going_back_to_the_default_library_keeps_other_settings(client, data_dir, tmp_path):
    config.write_settings({"libraryDir": str(tmp_path / "Lib"), "voice": {"local": {"base": "x"}}})
    reply = client.post("/api/system/library", json={"dir": None})
    assert reply.status_code == 200
    assert config.read_settings() == {"voice": {"local": {"base": "x"}}}
