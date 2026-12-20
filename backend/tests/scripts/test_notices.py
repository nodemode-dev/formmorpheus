"""setup/notices.py: THIRD-PARTY-NOTICES.txt covers what ships, its check notices when it does not, and the file reads
back as it was written."""
import importlib.util
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[3]
NOTICES = ROOT / "THIRD-PARTY-NOTICES.txt"


@pytest.fixture(scope="module")
def notices():
    spec = importlib.util.spec_from_file_location("fm_setup_notices", ROOT / "setup" / "notices.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_the_committed_notices_cover_everything_that_ships(notices):
    assert notices.check() == []


def test_every_section_has_a_licence_and_a_source(notices):
    sections = notices.parse(NOTICES.read_text(encoding="utf-8"))
    assert {s.kind for s in sections} == {"runtime", "python", "npm", "library", "crate", "binary"}
    for section in sections:
        assert section.licence and section.source, f"{section.kind} {section.name}"
        assert section.files or section.note, f"{section.kind} {section.name} has neither a text nor a note"


def test_the_texts_name_their_copyright_and_disclaimer(notices):
    text = NOTICES.read_text(encoding="utf-8")
    for line in ("python: fastapi 0.141.1", "python: pywinpty 3.0.5", "python: secretstorage 3.5.0", "python: pyinstaller 6.16.0",
                 "npm: mediabunny 1.61.5", "crate: tauri ", "runtime: python ", "binary: ffmpeg 7.1.5-2",
                 "GNU LESSER GENERAL PUBLIC LICENSE", "Copyright (c) 2018 Sebastián Ramírez"):
        assert line in text


def test_render_and_parse_round_trip_with_shared_texts(notices):
    same = ("LICENSE", "the same licence\n")
    sections = [notices.Section("crate", "a", "1.0.0", "MIT", "https://a", [same]),
                notices.Section("crate", "b", "2.0.0", "MIT", "https://b", [same, ("COPYRIGHT", "only b\n")]),
                notices.Section("binary", "c", "3", "LGPL-2.1-or-later", "https://c", [], "Not bundled.")]
    text = notices.render(sections)
    assert text.count("the same licence") == 1
    back = {(s.kind, s.name, s.version): s for s in notices.parse(text)}
    assert back[("crate", "b", "2.0.0")].files == [same, ("COPYRIGHT", "only b\n")]
    assert back[("binary", "c", "3")].note == "Not bundled."
    assert notices.render(list(back.values())) == text


def test_the_check_names_a_crate_that_ships_without_a_notice_and_one_that_no_longer_ships(notices, tmp_path):
    sections = notices.parse(NOTICES.read_text(encoding="utf-8"))
    tauri = next(s for s in sections if s.kind == "crate" and s.name == "tauri")
    stale = [s for s in sections if s is not tauri] + [notices.Section("crate", "gone", "0.1.0", "MIT", "https://gone", [], "x")]
    path = tmp_path / "notices.txt"
    path.write_text(notices.render(stale), encoding="utf-8")
    problems = notices.check(str(path))
    assert f"crate tauri {tauri.version} ships but has no notice" in problems
    assert "crate gone 0.1.0 has a notice but no longer ships" in problems


def test_the_check_names_a_pinned_python_package_listed_at_another_version(notices, tmp_path):
    sections = notices.parse(NOTICES.read_text(encoding="utf-8"))
    moved = [notices.Section(s.kind, s.name, "0.0.1" if (s.kind, s.name) == ("python", "fastapi") else s.version,
                             s.licence, s.source, s.files, s.note) for s in sections]
    path = tmp_path / "notices.txt"
    path.write_text(notices.render(moved), encoding="utf-8")
    assert "python fastapi 0.141.1 is pinned but the notices list 0.0.1" in notices.check(str(path))


def test_a_missing_file_is_reported(notices, tmp_path):
    problems = notices.check(str(tmp_path / "none.txt"))
    assert len(problems) == 1 and problems[0].endswith("none.txt is missing")


def test_crates_published_without_a_licence_file_carry_the_vendored_texts_and_their_source(notices):
    sections = notices.parse(NOTICES.read_text(encoding="utf-8"))
    crates = {s.name: s for s in sections if s.kind == "crate"}
    assert not [name for name, s in crates.items() if not s.files], "a crate still has no licence text"
    assert "from https://github.com/madsmtm/objc2 at " in crates["objc2"].note
    assert "reconstructed from the SPDX MPL-2.0 text" in crates["selectors"].note


def test_a_vendored_folder_gives_its_files_without_source_txt_and_a_note(notices, tmp_path):
    crates = __import__("notices_crates")
    folder = tmp_path / "demo-1.0.0"
    folder.mkdir()
    (folder / "LICENSE").write_text("the text\n", encoding="utf-8")
    (folder / "SOURCE.txt").write_text("Upstream licence files.\nRepository: https://example.org/demo\nRef: abc123\n",
                                       encoding="utf-8")
    files, note = crates.vendored_texts(("demo", "1.0.0"), str(tmp_path))
    assert files == [("LICENSE", "the text\n")]
    assert note.endswith("from https://example.org/demo at abc123.")
    assert crates.vendored_texts(("absent", "0.1.0"), str(tmp_path)) is None
