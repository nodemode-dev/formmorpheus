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


def pinned(cmd: list, demuxer: str) -> None:
    at = cmd.index("-i")
    assert cmd[at - 6:at] == ["-protocol_whitelist", "file,pipe", "-format_whitelist", ",".join(transcode.MEDIA_DEMUXERS), "-f", demuxer]


def test_every_ffmpeg_conversion_of_an_import_is_pinned_to_the_local_file_and_its_container(tmp_path):
    info = FfmpegInfo(path="/fake/ffmpeg", version="7")
    for kind, demuxer in (("audio", "aiff"), ("video", "mov")):
        pinned(transcode._command(info, tmp_path / "in.aif", tmp_path / "out.wav", kind, False, "libx264", demuxer), demuxer)


@pytest.mark.parametrize("demuxer", ["hls", "concat", "dash", "imf", "sdp", "image2", ""])
def test_a_conversion_never_starts_with_a_list_or_unknown_container(tmp_path, demuxer):
    with pytest.raises(RuntimeError):
        transcode._command(FfmpegInfo(path="/fake/ffmpeg", version="7"), tmp_path / "in.bin", tmp_path / "out.wav", "audio", False, "", demuxer)


def test_the_allowed_containers_hold_no_list_or_manifest_demuxer():
    assert not set(transcode.MEDIA_DEMUXERS) & transcode.LIST_DEMUXERS
    assert {"hls", "dash", "concat", "imf", "sdp"} <= transcode.LIST_DEMUXERS


def probe_with(monkeypatch, text: bytes) -> list:
    seen: list = []

    class Proc:
        async def communicate(self):
            return b"", text

    async def spawn(*argv, **kwargs):
        seen.append(list(argv))
        return Proc()

    monkeypatch.setattr(transcode.asyncio, "create_subprocess_exec", spawn)
    return seen


def test_the_duration_probe_is_limited_to_the_local_file_and_real_containers(monkeypatch, tmp_path):
    seen = probe_with(monkeypatch, b"Input #0, mov,mp4,m4a,3gp,3g2,mj2, from 'in.mov':\n  Duration: 00:00:02.00, start: 0\n")
    assert asyncio.run(transcode._duration("/fake/ffmpeg", tmp_path / "in.mov")) == (2.0, False, "mov")
    at = seen[0].index("-i")
    assert seen[0][at - 4:at] == ["-protocol_whitelist", "file", "-format_whitelist", ",".join(transcode.MEDIA_DEMUXERS)]


@pytest.mark.parametrize("text", [b"Input #0, hls, from 'in.bin':\n  Duration: 00:00:02.00\n", b"Input #0, concat, from 'in.bin':\n",
                                  b"Input #0, dash, from 'in.bin':\n", b"Input #0, image2, from 'in.bin':\n",
                                  b"[in#0] Format not on whitelist\nin.bin: Invalid argument\n", b""])
def test_the_duration_probe_refuses_a_list_or_unknown_container(monkeypatch, tmp_path, text):
    probe_with(monkeypatch, text)
    with pytest.raises(RuntimeError, match="not a picture"):
        asyncio.run(transcode._duration("/fake/ffmpeg", tmp_path / "in.bin"))


def test_the_heic_fallback_is_limited_to_the_local_file(monkeypatch, tmp_path):
    import subprocess

    seen: list = []

    def fake_run(argv, **kwargs):
        seen.append(argv)
        Path(argv[-1]).write_bytes(b"png")
        return subprocess.CompletedProcess(argv, 0, "", "")

    monkeypatch.setattr(subprocess, "run", fake_run)
    transcode._heif_with_ffmpeg(FfmpegInfo(path="/fake/ffmpeg", version="7"), tmp_path / "in.heic", tmp_path / "out.png")
    pinned(seen[0], "mov")


def test_a_real_ffmpeg_reads_a_sound_and_refuses_a_list_of_files(tmp_path):
    import shutil
    import subprocess

    path = shutil.which("ffmpeg")
    if path is None:
        pytest.skip("no ffmpeg on PATH")
    sound = tmp_path / "a.wav"
    subprocess.run([path, "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "sine=d=1", str(sound)], check=True, stdin=subprocess.DEVNULL)
    assert asyncio.run(transcode._duration(path, sound))[2] == "wav"
    listed = tmp_path / "in.bin"
    listed.write_text(f"ffconcat version 1.0\nfile '{sound}'\n")
    with pytest.raises(RuntimeError, match="not a picture"):
        asyncio.run(transcode._duration(path, listed))
