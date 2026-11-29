import os
import subprocess
from pathlib import Path

import pytest

from app.services import agent_lookup


@pytest.fixture(autouse=True)
def clean(monkeypatch):
    agent_lookup.forget()
    monkeypatch.setattr(agent_lookup, "shell_path", lambda *a, **k: ([], "your shell (test)"))
    yield
    agent_lookup.forget()


@pytest.fixture
def probe(monkeypatch):
    monkeypatch.setitem(agent_lookup.PROGRAMS, "probe", {"title": "Probe", "names": ("fm-probe-xyz",), "install": "get-probe"})
    return "probe"


def exe(path: Path) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("#!/bin/sh\n")
    path.chmod(0o755)
    return path


def test_short_replaces_the_home_folder_with_a_tilde():
    assert agent_lookup.short("/h/u/bin/x", "/h/u") == "~/bin/x"
    assert agent_lookup.short("/h/u", "/h/u") == "~"


def test_short_leaves_a_sibling_folder_with_the_same_prefix_alone():
    assert agent_lookup.short("/h/user2/x", "/h/u") == "/h/user2/x"
    assert agent_lookup.short("/x/y", "/") == "/x/y"


def test_install_prefers_the_windows_command_only_on_windows():
    spec = agent_lookup.PROGRAMS["claude"]
    assert agent_lookup.install("claude", "win32") == spec["install_windows"]
    assert agent_lookup.install("claude", "linux") == spec["install"]
    assert agent_lookup.install("codex", "win32") == agent_lookup.PROGRAMS["codex"]["install"]


def test_runnable_needs_an_executable_file_except_on_windows(tmp_path):
    plain = tmp_path / "plain"
    plain.write_text("x")
    plain.chmod(0o644)
    assert not agent_lookup.runnable(plain, "linux")
    assert agent_lookup.runnable(plain, "win32")
    assert agent_lookup.runnable(exe(tmp_path / "run"), "linux")
    assert not agent_lookup.runnable(tmp_path, "linux")
    assert not agent_lookup.runnable(tmp_path / "nothing", "win32")


def test_node_version_folders_are_listed_newest_first_by_number(tmp_path):
    home = tmp_path / "home"
    for v in ("v9.0.0", "v18.2.0", "v20.1.0"):
        (home / ".nvm" / "versions" / "node" / v).mkdir(parents=True)
    got = [p for p in agent_lookup.folders("claude", home, {}, "linux") if ".nvm" in str(p)]
    assert [p.parent.name for p in got] == ["v20.1.0", "v18.2.0", "v9.0.0"]
    assert all(p.name == "bin" for p in got)


def test_npm_prefix_adds_bin_on_linux_but_not_on_windows(tmp_path):
    env = {"NPM_CONFIG_PREFIX": str(tmp_path / "npm")}
    assert agent_lookup.folders("codex", tmp_path, env, "linux")[0] == tmp_path / "npm" / "bin"
    assert agent_lookup.folders("codex", tmp_path, env, "win32")[0] == tmp_path / "npm"


def test_folders_hold_no_duplicates_and_end_with_the_system_folders(tmp_path):
    env = {"NPM_CONFIG_PREFIX": str(tmp_path / "p"), "npm_config_prefix": str(tmp_path / "p")}
    got = agent_lookup.folders("claude", tmp_path, env, "darwin")
    assert len(got) == len(set(got))
    assert got[-3:] == agent_lookup.system_folders("darwin")
    assert tmp_path / "Library" / "pnpm" in got
    assert tmp_path / "Library" / "pnpm" not in agent_lookup.folders("claude", tmp_path, {}, "linux")


def test_windows_folders_use_local_and_roaming_roots_and_no_system_folders(tmp_path):
    env = {"LOCALAPPDATA": str(tmp_path / "L"), "APPDATA": str(tmp_path / "R")}
    got = agent_lookup.folders("claude", tmp_path, env, "win32")
    assert tmp_path / "L" / "Programs" / "claude" in got
    assert tmp_path / "R" / "Programs" / "claude" in got
    assert not set(agent_lookup.system_folders("linux")) & set(got)


def test_windows_candidates_try_each_program_ending(tmp_path):
    got = agent_lookup.candidates("codex", tmp_path, {"LOCALAPPDATA": str(tmp_path / "L")}, "win32")
    first = tmp_path / ".local" / "bin"
    assert [first / "codex.exe", first / "codex.cmd", first / "codex.bat"] == [c for c in got if c.parent == first]


def test_windows_search_finds_named_folders_one_and_two_levels_down(tmp_path):
    local = tmp_path / "L"
    (local / "Google" / "Antigravity" / "bin").mkdir(parents=True)
    (local / "agy-tools").mkdir(parents=True)
    (local / "Other" / "stuff").mkdir(parents=True)
    got = {c.parent for c in agent_lookup.candidates("antigravity", tmp_path, {"LOCALAPPDATA": str(local)}, "win32")}
    assert local / "Google" / "Antigravity" in got
    assert local / "agy-tools" in got
    assert local / "Other" / "stuff" not in got


def test_find_uses_a_runnable_setting_first(tmp_path):
    prog = exe(tmp_path / "mine" / "claude")
    found = agent_lookup.find("claude", str(prog), env={"PATH": ""}, home=tmp_path, platform="linux")
    assert (found.path, found.how, found.state) == (str(prog), "setting", "found")


def test_find_records_an_unusable_setting_and_an_empty_one(tmp_path, probe):
    bad = tmp_path / "not-a-program"
    bad.write_text("x")
    one = agent_lookup.find(probe, str(bad), env={"PATH": ""}, home=tmp_path, platform="linux")
    two = agent_lookup.find(probe, "  ", env={"PATH": ""}, home=tmp_path, platform="linux")
    assert one.state == "missing" and str(bad) in one.looked[0]
    assert two.looked[0] == "your setting (empty)"


def test_find_uses_the_override_variable_before_the_path(tmp_path):
    dev = exe(tmp_path / "dev" / "claude")
    other = exe(tmp_path / "onpath" / "claude")
    env = {"FM_DEV_CLAUDE": str(dev), "PATH": str(other.parent)}
    found = agent_lookup.find("claude", None, ("FM_DEV_CLAUDE",), env=env, home=tmp_path, platform="linux")
    assert (found.path, found.how) == (str(dev), "override")


def test_find_on_the_engine_path(tmp_path, probe):
    hit = exe(tmp_path / "bin" / "fm-probe-xyz")
    found = agent_lookup.find(probe, env={"PATH": str(hit.parent)}, home=tmp_path, platform="linux")
    assert (found.path, found.how, found.state) == (str(hit), "path", "found")


def test_find_in_a_known_install_folder_under_home(tmp_path, probe):
    hit = exe(tmp_path / ".local" / "bin" / "fm-probe-xyz")
    found = agent_lookup.find(probe, env={"PATH": ""}, home=tmp_path, platform="linux")
    assert (found.path, found.how) == (str(hit), "folder")


def test_find_falls_back_to_the_shell_path(tmp_path, monkeypatch, probe):
    hit = exe(tmp_path / "shellbin" / "fm-probe-xyz")
    monkeypatch.setattr(agent_lookup, "shell_path", lambda *a, **k: ([str(hit.parent)], "note"))
    found = agent_lookup.find(probe, env={"PATH": ""}, home=tmp_path, platform="linux")
    assert (found.path, found.how) == (str(hit), "shell")


def test_a_missing_program_records_every_place_it_looked(tmp_path, probe):
    found = agent_lookup.find(probe, "", env={"PATH": ""}, home=tmp_path, platform="linux")
    assert found.state == "missing" and found.path is None
    assert found.looked[0] == "your setting (empty)"
    assert found.looked[1] == "PATH (empty)"
    assert "~/.local/bin" in found.looked[2]
    assert found.looked[3] == "your shell (test)"


def test_a_generic_agent_name_outside_its_vendor_folder_is_not_trusted(tmp_path):
    plain = exe(tmp_path / "generic" / "agent")
    vendor = exe(tmp_path / "cursor-cli" / "agent")
    assert agent_lookup._on_path("cursor", str(plain.parent)) is None
    assert agent_lookup._on_path("cursor", str(vendor.parent)) == str(vendor)


def test_start_argv_runs_through_the_login_shell_with_quoting():
    argv = agent_lookup.start_argv(["/opt/my tools/claude", "--version", "it's"], {"SHELL": "/bin/bash"}, "linux")
    assert argv[:3] == ["/bin/bash", "-l", "-c"]
    assert argv[3] == "exec '/opt/my tools/claude' --version 'it'\"'\"'s'"


def test_start_argv_quotes_for_fish_with_backslashes():
    argv = agent_lookup.start_argv(["a b", "it's"], {"SHELL": "/usr/bin/fish"}, "linux")
    assert argv[3] == "exec 'a b' 'it\\'s'"


def test_start_argv_on_windows_puts_the_interpreter_before_a_cmd_only():
    assert agent_lookup.start_argv(["C:\\x\\codex.CMD", "-v"], {"COMSPEC": "C:\\cmd.exe"}, "win32") == ["C:\\cmd.exe", "/c", "C:\\x\\codex.CMD", "-v"]
    assert agent_lookup.start_argv(["C:\\x\\codex.exe"], {}, "win32") == ["C:\\x\\codex.exe"]


def test_shell_path_falls_back_to_login_only_and_is_kept(monkeypatch):
    monkeypatch.undo()
    agent_lookup.forget()
    calls = []

    def ask(shell, flags, env, timeout):
        calls.append(flags)
        return None if "-i" in flags else ["/a", "/b"]

    monkeypatch.setattr(agent_lookup, "_ask_shell", ask)
    path, note = agent_lookup.shell_path({"SHELL": "/bin/zsh"}, 3, platform="linux")
    again, _ = agent_lookup.shell_path({"SHELL": "/bin/zsh"}, 3, platform="linux")
    assert path == again == ["/a", "/b"]
    assert "zsh" in note and "login only" in note
    assert calls == [["-l", "-i"], ["-l"]]


def test_shell_path_with_no_answer_gives_an_empty_list(monkeypatch):
    monkeypatch.undo()
    agent_lookup.forget()
    monkeypatch.setattr(agent_lookup, "_ask_shell", lambda *a: None)
    path, note = agent_lookup.shell_path({"SHELL": "/bin/bash"}, 2, platform="linux")
    assert path == [] and "bash" in note


def test_child_env_orders_path_and_filters_claude_variables(tmp_path, monkeypatch):
    monkeypatch.setattr(agent_lookup, "shell_path", lambda *a, **k: (["/shell/bin", "/prog"], "n"))
    base = {"PATH": "/engine/bin", "CLAUDE_STRAY": "1", "CLAUDE_CONFIG_DIR": "/c", "LD_LIBRARY_PATH": "/frozen", "LD_LIBRARY_PATH_ORIG": "/orig"}
    env = agent_lookup.child_env("/prog/claude", base, {"TOKEN": "t"}, ("/front",), tmp_path / "home", "linux")
    parts = env["PATH"].split(os.pathsep)
    assert parts[:3] == ["/prog", "/front", "/shell/bin"]
    assert parts[-1] == "/engine/bin"
    assert len(parts) == len(set(parts))
    assert "CLAUDE_STRAY" not in env and env["CLAUDE_CONFIG_DIR"] == "/c"
    assert env["LD_LIBRARY_PATH"] == "/orig" and env["TOKEN"] == "t"


def test_child_env_drops_the_library_path_of_a_frozen_engine(tmp_path):
    env = agent_lookup.child_env(None, {"PATH": "", "_MEIPASS2": "x", "LD_LIBRARY_PATH": "/bundle"}, home=tmp_path, platform="linux")
    assert "LD_LIBRARY_PATH" not in env


def fake_run(result, calls):
    def run(cmd, env, timeout=15.0, platform=None):
        calls.append(cmd)
        if isinstance(result, BaseException):
            raise result
        return result
    return run


def test_check_reports_runs_with_the_version_and_keeps_the_answer(tmp_path, monkeypatch):
    prog = exe(tmp_path / "claude")
    calls = []
    monkeypatch.setattr(agent_lookup, "run", fake_run(subprocess.CompletedProcess([], 0, "claude 2.1.3 (Claude Code)\n", ""), calls))
    found = agent_lookup.check(agent_lookup.Found("claude", "Claude Code", str(prog)), env={})
    agent_lookup.check(agent_lookup.Found("claude", "Claude Code", str(prog)), env={})
    assert (found.state, found.version) == ("runs", "2.1.3")
    assert calls == [[str(prog), "--version"]]
    agent_lookup.check(agent_lookup.Found("claude", "Claude Code", str(prog)), env={}, fresh=True)
    assert len(calls) == 2


def test_check_reports_broken_with_the_last_error_line(tmp_path, monkeypatch):
    prog = exe(tmp_path / "codex")
    out = subprocess.CompletedProcess([], 2, "", "warming up\nnode: not found\n\n")
    monkeypatch.setattr(agent_lookup, "run", fake_run(out, []))
    found = agent_lookup.check(agent_lookup.Found("codex", "Codex", str(prog)), env={})
    assert (found.state, found.error, found.version) == ("broken", "node: not found", None)


def test_check_reports_a_silent_failure_by_its_exit_code(tmp_path, monkeypatch):
    prog = exe(tmp_path / "codex")
    monkeypatch.setattr(agent_lookup, "run", fake_run(subprocess.CompletedProcess([], 7, "", ""), []))
    found = agent_lookup.check(agent_lookup.Found("codex", "Codex", str(prog)), env={})
    assert found.state == "broken" and "7" in found.error


def test_check_reports_a_timeout_as_broken(tmp_path, monkeypatch):
    prog = exe(tmp_path / "agy")
    monkeypatch.setattr(agent_lookup, "run", fake_run(subprocess.TimeoutExpired("x", 4), []))
    found = agent_lookup.check(agent_lookup.Found("antigravity", "Antigravity", str(prog)), env={}, timeout=4)
    assert found.state == "broken" and "--version" in found.error


def test_check_leaves_a_missing_program_alone(monkeypatch):
    monkeypatch.setattr(agent_lookup, "run", fake_run(AssertionError("must not run"), []))
    found = agent_lookup.check(agent_lookup.Found("codex", "Codex"))
    assert found.state == "missing"


def test_answer_says_installed_only_when_the_program_runs():
    runs = agent_lookup.Found("codex", "Codex", "/x/codex", "path", "runs", "1.0")
    broken = agent_lookup.Found("codex", "Codex", "/x/codex", "path", "broken", error="bad")
    missing = agent_lookup.Found("codex", "Codex", looked=["PATH (empty)"])
    assert agent_lookup.answer(runs)["installed"] is True
    assert agent_lookup.answer(broken)["installed"] is False and agent_lookup.answer(broken)["finding"] == "broken"
    got = agent_lookup.answer(missing, "npm i codex")
    assert (got["installed"], got["path"], got["finding"], got["looked"]) == (False, None, "missing", ["PATH (empty)"])


def test_sentence_for_a_missing_program_names_the_places_and_the_install_command():
    said = agent_lookup.sentence(agent_lookup.Found("codex", "Codex", looked=["A", "B"]), "npm i codex", "give its path")
    assert said.startswith("Codex")
    assert "A; B" in said and "npm i codex" in said and "give its path" in said
    assert " I" in said.split("A; B.")[1][:3]


def test_sentence_for_a_found_program_gives_the_path_and_how():
    said = agent_lookup.sentence(agent_lookup.Found("codex", "Codex", "/x/codex", "shell", "runs"))
    assert "/x/codex" in said and agent_lookup.HOW["shell"] in said
    broken = agent_lookup.sentence(agent_lookup.Found("codex", "Codex", "/x/codex", "path", "broken", error="E42"))
    assert "E42" in broken


NODE_SHIM = """@ECHO off
GOTO start
:find_dp0
SET dp0=%~dp0
EXIT /b
:start
SETLOCAL
CALL :find_dp0

IF EXIST "%dp0%\\node.exe" (
  SET "_prog=%dp0%\\node.exe"
) ELSE (
  SET "_prog=node"
  SET PATHEXT=%PATHEXT:;.JS;=;%
)

endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\node_modules\\pkg\\cli.js" %*
"""
EXE_SHIM = '@ECHO off\r\n"%dp0%\\node_modules\\pkg\\bin\\tool.exe"   %*\r\n'
PROMPT = 'make the title say "Hi & welcome" (FormMorpheus window: movie "Tom & Jerry")'


def shim(folder: Path, text: str, *files: str) -> Path:
    for rel in files:
        target = folder.joinpath(*rel.split("\\"))
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text("")
    path = folder / "claude.cmd"
    path.write_text(text)
    return path


def test_start_argv_on_windows_runs_an_npm_shim_with_the_node_beside_it(tmp_path):
    path = shim(tmp_path, NODE_SHIM, "node.exe", "node_modules\\pkg\\cli.js")
    argv = agent_lookup.start_argv([str(path), "--flag", PROMPT], {"COMSPEC": "C:\\cmd.exe"}, "win32")
    assert argv == [str(tmp_path / "node.exe"), str(tmp_path / "node_modules" / "pkg" / "cli.js"), "--flag", PROMPT]


def test_start_argv_on_windows_runs_an_npm_shim_with_node_from_path(tmp_path):
    path = shim(tmp_path / "npm", NODE_SHIM, "node_modules\\pkg\\cli.js")
    node = exe(tmp_path / "bin" / "node")
    argv = agent_lookup.start_argv([str(path), PROMPT], {"PATH": str(node.parent)}, "win32")
    assert argv == [str(node), str(tmp_path / "npm" / "node_modules" / "pkg" / "cli.js"), PROMPT]


def test_start_argv_on_windows_runs_the_program_an_npm_shim_names(tmp_path):
    path = shim(tmp_path, EXE_SHIM, "node_modules\\pkg\\bin\\tool.exe")
    argv = agent_lookup.start_argv([str(path), PROMPT], {}, "win32")
    assert argv == [str(tmp_path / "node_modules" / "pkg" / "bin" / "tool.exe"), PROMPT]


def test_start_argv_on_windows_keeps_the_interpreter_when_the_shim_target_is_missing(tmp_path):
    path = shim(tmp_path, NODE_SHIM)
    argv = agent_lookup.start_argv([str(path), "-v"], {"COMSPEC": "C:\\cmd.exe"}, "win32")
    assert argv == ["C:\\cmd.exe", "/c", str(path), "-v"]


def test_start_argv_on_windows_passes_plain_words_to_a_cmd_unchanged():
    argv = agent_lookup.start_argv(["C:\\x\\claude.cmd", "--flag", "say hi to the movie, 'Tom'"], {"COMSPEC": "C:\\cmd.exe"}, "win32")
    assert argv == ["C:\\cmd.exe", "/c", "C:\\x\\claude.cmd", "--flag", "say hi to the movie, 'Tom'"]


def test_start_argv_on_windows_refuses_a_long_prompt_for_a_cmd_and_names_stdin():
    with pytest.raises(agent_lookup.CommandLineRefused, match="standard input or a file"):
        agent_lookup.start_argv(["C:\\x\\claude.cmd", "--flag", PROMPT], {}, "win32")


@pytest.mark.parametrize("word", ["a&b", "x|y", "(z)", "a^b", "a<b", "a>b", "wow!", '"q"', "say\nhi", "tab\there\x00",
                                  "50% off", "%PATH%", "a\x7fb", "a\x1bb", "Tom & Jerry", "say (hi)", 'say "hi"', "50 %"])
def test_start_argv_on_windows_refuses_interpreter_characters_for_a_cmd_with_or_without_spaces(word):
    with pytest.raises(agent_lookup.CommandLineRefused):
        agent_lookup.start_argv(["C:\\x\\claude.cmd", word], {}, "win32")


@pytest.mark.parametrize("path", ["C:\\a&b\\claude.cmd", "C:\\Program Files (x86)\\x\\tool.cmd", "C:\\50%\\x.cmd", 'C:\\a"b\\x.bat'])
def test_start_argv_on_windows_refuses_a_cmd_path_the_interpreter_would_read(path):
    with pytest.raises(agent_lookup.CommandLineRefused, match="path of this program"):
        agent_lookup.start_argv([path, "-v"], {}, "win32")


def test_start_argv_on_windows_refuses_spaced_text_when_the_cmd_path_has_a_space():
    for words in (["C:\\Program Files\\x\\claude.cmd", "say hi"], ["C:\\Program Files\\x\\claude.cmd", ""],
                  ["C:\\Program Files\\x\\claude.cmd", "tab\there"], ["C:\\Users\\a@b c\\claude.cmd"]):
        with pytest.raises(agent_lookup.CommandLineRefused):
            agent_lookup.start_argv(words, {}, "win32")


def test_start_argv_on_windows_keeps_a_cmd_path_with_a_space_when_no_other_word_is_quoted():
    argv = agent_lookup.start_argv(["C:\\Program Files\\x\\tool.cmd", "-v"], {"COMSPEC": "C:\\cmd.exe"}, "win32")
    assert argv == ["C:\\cmd.exe", "/c", "C:\\Program Files\\x\\tool.cmd", "-v"]
    assert subprocess.list2cmdline(argv[1:]).count('"') == 2


@pytest.mark.parametrize("name", ["C:\\x\\claude.cmd.", "C:\\x\\claude.BAT ", "C:\\x\\claude.cmd. .", "C:\\x\\claude.Cmd::$DATA"])
def test_start_argv_on_windows_treats_a_trailing_dot_space_or_stream_name_as_a_cmd(name):
    with pytest.raises(agent_lookup.CommandLineRefused):
        agent_lookup.start_argv([name, "a&b"], {}, "win32")


def test_start_argv_on_windows_never_starts_a_shim_through_a_node_that_is_a_cmd(tmp_path):
    text = NODE_SHIM.replace("node.exe", "node.cmd").replace('SET "_prog=node"', 'SET "_prog=%dp0%\\node.bat"')
    path = shim(tmp_path, text, "node.cmd", "node.bat", "node_modules\\pkg\\cli.js")
    argv = agent_lookup.start_argv([str(path), "-v"], {"COMSPEC": "C:\\cmd.exe"}, "win32")
    assert argv == ["C:\\cmd.exe", "/c", str(path), "-v"]


@pytest.mark.parametrize("name", ["claude.CMD", "claude.Cmd", "claude.cmd.", "claude.cmd ", "claude.bat"])
def test_start_argv_on_windows_follows_an_npm_shim_in_any_letter_case_or_with_trailing_dots(tmp_path, name):
    shim(tmp_path, NODE_SHIM, "node.exe", "node_modules\\pkg\\cli.js").rename(tmp_path / name)
    argv = agent_lookup.start_argv([str(tmp_path / name), PROMPT], {"COMSPEC": "C:\\cmd.exe"}, "win32")
    assert argv == [str(tmp_path / "node.exe"), str(tmp_path / "node_modules" / "pkg" / "cli.js"), PROMPT]


PNPM_SHIM = ('@SETLOCAL\r\n@IF NOT DEFINED NODE_PATH (\r\n  @SET "NODE_PATH=C:\\pnpm\\global\\5\\node_modules"\r\n) ELSE (\r\n'
             '  @SET "NODE_PATH=%NODE_PATH%;C:\\pnpm\\global\\5\\node_modules"\r\n)\r\n@IF EXIST "%~dp0\\node.exe" (\r\n'
             '  "%~dp0\\node.exe"  "%~dp0\\global\\5\\node_modules\\pkg\\cli.js" %*\r\n) ELSE (\r\n'
             '  @SET PATHEXT=%PATHEXT:;.JS;=;%\r\n  node  "%~dp0\\global\\5\\node_modules\\pkg\\cli.js" %*\r\n)\r\n')


def test_start_argv_on_windows_follows_a_pnpm_shim_and_does_not_carry_node_path(tmp_path):
    path = shim(tmp_path, PNPM_SHIM, "global\\5\\node_modules\\pkg\\cli.js")
    node = exe(tmp_path / "bin" / "node")
    env = {"COMSPEC": "C:\\cmd.exe", "PATH": str(node.parent)}
    argv = agent_lookup.start_argv([str(path), PROMPT], env, "win32")
    assert argv == [str(node), str(tmp_path / "global" / "5" / "node_modules" / "pkg" / "cli.js"), PROMPT]
    assert "NODE_PATH" not in env


def test_start_argv_on_windows_follows_a_bun_shim_with_its_own_bun(tmp_path):
    path = shim(tmp_path, '@"%~dp0\\bun.exe" "%~dp0\\install\\global\\node_modules\\pkg\\cli.js" %*\r\n',
                "bun.exe", "install\\global\\node_modules\\pkg\\cli.js")
    argv = agent_lookup.start_argv([str(path), PROMPT], {"COMSPEC": "C:\\cmd.exe"}, "win32")
    assert argv == [str(tmp_path / "bun.exe"), str(tmp_path / "install" / "global" / "node_modules" / "pkg" / "cli.js"), PROMPT]


def test_start_argv_on_windows_does_not_follow_a_shim_whose_lines_name_different_runners(tmp_path):
    text = '@IF EXIST "%~dp0\\node.exe" (\r\n  "%~dp0\\node.exe" "%~dp0\\a\\cli.js" %*\r\n) ELSE (\r\n  bun "%~dp0\\a\\cli.js" %*\r\n)\r\n'
    path = shim(tmp_path, text, "node.exe", "bun.exe", "a\\cli.js")
    assert agent_lookup.shim_target(str(path), {}) is None
    assert agent_lookup.start_argv([str(path), "-v"], {"COMSPEC": "C:\\cmd.exe"}, "win32") == ["C:\\cmd.exe", "/c", str(path), "-v"]


def test_check_reports_text_the_interpreter_cannot_take_as_broken():
    found = agent_lookup.Found("claude", "Claude Code", "C:\\a&b\\claude.cmd", "path", "found")
    checked = agent_lookup.check(found, {}, platform="win32", fresh=True)
    assert checked.state == "broken" and "standard input or a file" in checked.error


def test_the_finder_matches_the_hash_recorded_for_its_version():
    import hashlib
    import importlib.util

    root = Path(__file__).resolve().parents[3]
    spec = importlib.util.spec_from_file_location("fm_setup_agents", root / "setup" / "agents.py")
    agents = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(agents)
    raw = (root / "backend" / "app" / "services" / "agent_lookup.py").read_bytes()
    assert agent_lookup.VERSION == "1.1.0"
    assert agents.LOOKUP_HASHES[agent_lookup.VERSION] == hashlib.sha256(raw).hexdigest()
    assert agents.lookup_problems() == []


def test_start_argv_on_windows_leaves_an_exe_argument_as_it_is():
    assert agent_lookup.start_argv(["C:\\x\\claude.exe", 'say "hi" & 50%'], {}, "win32") == ["C:\\x\\claude.exe", 'say "hi" & 50%']
