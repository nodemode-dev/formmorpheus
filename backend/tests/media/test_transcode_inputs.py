import asyncio
from pathlib import Path

import pytest

from app.routers import transcode
from app.services.ffmpeg import FfmpegInfo


@pytest.fixture
def ffmpeg(monkeypatch):
    calls: list = []
    info = FfmpegInfo(path="/fake/ffmpeg", version="7", encoders=["libx264"])
    monkeypatch.setattr(transcode.ff, "probe", lambda *a, **k: info)

    def no_task(coro):
        coro.close()

    monkeypatch.setattr(transcode.asyncio, "create_task", no_task)
    return calls


def leftovers(data_dir: Path) -> list:
    return [p for p in data_dir.rglob("*") if p.parent.name.startswith("import-")]


@pytest.mark.parametrize("head", [b"#EXTM3U\n#EXTINF:1,\nhttps://example.invalid/a.ts\n", b"\xef\xbb\xbf  ffconcat version 1.0\n", b"file 'a.wav'\n", b"[playlist]\n"])
def test_an_import_that_starts_as_a_list_of_files_is_refused(client, ffmpeg, data_dir, head):
    reply = client.post("/api/transcode?kind=audio&name=clip.aif", content=head)
    assert reply.status_code == 400
    assert leftovers(data_dir) == []


def test_an_import_of_a_binary_sound_is_taken(client, ffmpeg):
    reply = client.post("/api/transcode?kind=audio&name=clip.aif", content=b"FORM\x00\x00\x00\x10AIFFCOMM" + b"\x00" * 40)
    assert reply.status_code == 200


@pytest.mark.parametrize("name,kept", [("clip.aif", "in.aif"), ("clip.M3U8", "in.bin"), ("list.ffconcat", "in.bin"), ("a.txt", "in.bin"),
                                       ("noext", "in.bin"), ("bad.a-b", "in.bin")])
def test_the_input_keeps_only_a_media_ending(name, kept):
    assert transcode._input_name(name) == kept


def test_every_ffmpeg_read_of_an_import_is_limited_to_the_local_file(tmp_path):
    info = FfmpegInfo(path="/fake/ffmpeg", version="7")
    for kind in ("audio", "video"):
        cmd = transcode._command(info, tmp_path / "in.aif", tmp_path / "out.wav", kind, False, "libx264")
        at = cmd.index("-i")
        assert cmd[at - 2:at] == ["-protocol_whitelist", "file"]


def test_the_duration_probe_is_limited_to_the_local_file(monkeypatch, tmp_path):
    seen: list = []

    class Proc:
        async def communicate(self):
            return b"", b"Duration: 00:00:02.00"

    async def spawn(*argv, **kwargs):
        seen.append(list(argv))
        return Proc()

    monkeypatch.setattr(transcode.asyncio, "create_subprocess_exec", spawn)
    assert asyncio.run(transcode._duration("/fake/ffmpeg", tmp_path / "in.aif"))[0] == 2.0
    at = seen[0].index("-i")
    assert seen[0][at - 2:at] == ["-protocol_whitelist", "file"]


def test_the_heic_fallback_is_limited_to_the_local_file(monkeypatch, tmp_path):
    import subprocess

    seen: list = []

    def fake_run(argv, **kwargs):
        seen.append(argv)
        Path(argv[-1]).write_bytes(b"png")
        return subprocess.CompletedProcess(argv, 0, "", "")

    monkeypatch.setattr(subprocess, "run", fake_run)
    transcode._heif_with_ffmpeg(FfmpegInfo(path="/fake/ffmpeg", version="7"), tmp_path / "in.heic", tmp_path / "out.png")
    at = seen[0].index("-i")
    assert seen[0][at - 2:at] == ["-protocol_whitelist", "file"]
