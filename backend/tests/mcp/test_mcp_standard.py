"""The MCP standard: who may reach /mcp and /api, the window's claim, the tool contract, consent per call and per tool,
and the files an agent names. Imports of new modules sit inside the tests so the file also loads on older code."""
import importlib
import json
import os
import stat
import subprocess
import sys
from pathlib import Path

import pytest

from app.core import config, window_key
from app.routers import mcp
from app.services import agent_access, bridge

from mcp_helpers import rpc, text

ROOT = Path(__file__).resolve().parents[3]


@pytest.fixture(autouse=True)
def fresh(monkeypatch):
    monkeypatch.setattr(mcp, "_declined", [0.0] if isinstance(mcp._declined, list) else {})
    monkeypatch.setattr(mcp, "ALWAYS_TOOLS", set(), raising=False)
    monkeypatch.setattr(mcp, "_waiting", [0], raising=False)
    monkeypatch.setattr(bridge, "live", lambda: False)
    monkeypatch.setattr(mcp.ff, "probe", lambda: None)
    monkeypatch.setattr(window_key, "STATE", {"claimed": False, "secondClaim": False})
    monkeypatch.delenv(window_key.STDOUT_ENV, raising=False)
    yield


@pytest.fixture
def agent_token(data_dir):
    from app.core import agent_key

    agent_key.issue(data_dir)
    yield agent_key.read(data_dir)
    agent_key.withdraw()


def asked(monkeypatch, said, seen):
    async def ask(agent, what, offers, timeout):
        seen.append({"agent": agent, "what": what, "offers": offers, "timeout": timeout})
        return said

    monkeypatch.setattr(bridge, "live", lambda: True)
    monkeypatch.setattr(bridge, "ask", ask)


def tool_call(client, name, arguments, headers=None, client_name=None):
    params = {"name": name, "arguments": arguments}
    if client_name is not None:
        params["_meta"] = {"io.modelcontextprotocol/clientInfo": {"name": client_name}}
    response = rpc(client, "tools/call", params, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()["result"]


# The guard

def test_mcp_refuses_a_caller_with_no_key_with_403_not_401(anon_client):
    response = rpc(anon_client, "tools/list")
    assert response.status_code == 403
    assert "agent key" in response.json()["detail"]


def test_the_agent_key_opens_mcp(anon_client, agent_token):
    response = rpc(anon_client, "tools/list", headers={"Authorization": f"Bearer {agent_token}"})
    assert response.status_code == 200
    assert response.json()["result"]["tools"]


def test_the_agent_key_opens_nothing_under_api(anon_client, agent_token):
    bearer = {"Authorization": f"Bearer {agent_token}"}
    assert anon_client.get("/api/library", headers=bearer).status_code == 403
    assert anon_client.get("/api/agents/consent", headers=bearer).status_code == 403
    assert anon_client.post("/api/agents/choice", json={"value": "allowed"}, headers=bearer).status_code == 403
    assert anon_client.post("/api/agents/consent/q1", json={"choice": "always"}, headers=bearer).status_code == 403
    assert anon_client.post("/api/window/ticket", headers=bearer).status_code == 403
    assert anon_client.get("/api/mcp/bridge/next", headers=bearer).status_code == 403
    assert agent_access.choice() == "ask"


def test_a_wrong_agent_key_is_refused(anon_client, agent_token):
    assert rpc(anon_client, "tools/list", headers={"Authorization": f"Bearer {agent_token}x"}).status_code == 403
    assert rpc(anon_client, "tools/list", headers={"Authorization": "Bearer "}).status_code == 403


def test_an_agent_tab_token_opens_mcp_only(anon_client, monkeypatch):
    from app.services import claude_code

    token = claude_code.issue_plain("Codex in FormMorpheus")
    try:
        tab = {claude_code.INAPP_HEADER: token}
        assert rpc(anon_client, "tools/list", headers=tab).status_code == 200
        assert anon_client.get("/api/library", headers=tab).status_code == 403
        assert anon_client.post("/api/agents/choice", json={"value": "allowed"}, headers=tab).status_code == 403
    finally:
        claude_code.revoke(token)


def test_a_path_not_in_plain_form_is_refused_even_with_the_window_key(client):
    for path in ("/api/library/", "/api//library"):
        assert client.get(path, follow_redirects=False).status_code == 403, path
    assert client.get("/api/library").status_code == 200
    assert window_key.normal("/api/x/../library") == "/api/library"
    assert window_key.normal("//mcp/") == "/mcp"


def test_the_guard_refuses_dot_segments_it_receives_raw():
    import asyncio

    reached, sent = [], []

    async def app(scope, receive, send):
        reached.append(scope["path"])

    async def send(message):
        sent.append(message)

    guard = window_key.WindowKeyGuard(app)
    headers = [(window_key.HEADER.encode(), window_key.KEY.encode())]
    for path in ("/api/x/../library", "/api/./library", "/x/../api/library", "/mcp/../mcp"):
        asyncio.run(guard({"type": "http", "method": "GET", "path": path, "headers": headers}, None, send))
    assert reached == []
    assert [m["status"] for m in sent if m["type"] == "http.response.start"] == [403, 403, 403, 403]


def test_health_and_the_claim_state_stay_open(anon_client):
    assert anon_client.get("/api/health").status_code == 200
    assert anon_client.get("/api/window/key").status_code == 200


# The agent key on disk

def test_the_agent_key_file_is_private_and_the_engine_keeps_a_digest_only(data_dir):
    from app.core import agent_key

    path = agent_key.issue(data_dir)
    try:
        assert stat.S_IMODE(path.stat().st_mode) == 0o600
        token = agent_key.read(data_dir)
        assert agent_key.valid(token) and not agent_key.valid(token + "x")
        assert token not in repr(vars(agent_key))
    finally:
        agent_key.withdraw()


def test_withdraw_leaves_a_key_another_engine_wrote(data_dir):
    from app.core import agent_key

    path = agent_key.issue(data_dir)
    path.write_text("someone-else\n", encoding="utf-8")
    agent_key.withdraw()
    assert path.read_text(encoding="utf-8") == "someone-else\n"


# The window's claim

def test_there_is_no_first_come_claim(anon_client, monkeypatch):
    monkeypatch.setenv(getattr(window_key, "CLAIM_PRINT_ENV", "FORMMORPHEUS_WINDOW_CLAIM_PRINT"), "1")
    answer = anon_client.post("/api/window/key")
    assert answer.status_code in (403, 404)
    assert "key" not in answer.json()
    assert window_key.STATE["claimed"] is False


def test_with_no_terminal_the_claim_is_closed(anon_client, monkeypatch):
    monkeypatch.delenv("FORMMORPHEUS_WINDOW_CLAIM_PRINT", raising=False)
    monkeypatch.setattr(window_key, "_CLAIM_GIVEN", "", raising=False)
    monkeypatch.setattr(window_key.sys, "stderr", open(os.devnull, "w"))
    answer = anon_client.post("/api/window/key", json={"code": getattr(window_key, "CLAIM_CODE", "x")})
    assert answer.status_code == 404


def test_the_launcher_code_claims_once(anon_client, monkeypatch):
    monkeypatch.setenv("FORMMORPHEUS_WINDOW_CLAIM_PRINT", "1")
    assert anon_client.post("/api/window/key", json={"code": "wrong-code-wrong-code"}).status_code == 403
    right = {"code": window_key.CLAIM_CODE}
    assert anon_client.post("/api/window/key", json=right).json() == {"key": window_key.KEY}
    assert anon_client.post("/api/window/key", json=right).status_code == 409


def test_the_claim_code_never_stays_in_the_environment():
    assert "FORMMORPHEUS_WINDOW_CLAIM_CODE" not in os.environ
    assert window_key.CLAIM_ENV == "FORMMORPHEUS_WINDOW_CLAIM_CODE"


def test_the_claim_variables_are_taken_out_of_the_environment_at_start(tmp_path):
    code = ("import os\nfrom app.core import window_key\n"
            "print(window_key._CLAIM_GIVEN, window_key._PRINT_GIVEN, 'FORMMORPHEUS_WINDOW_CLAIM_CODE' in os.environ, "
            "'FORMMORPHEUS_WINDOW_CLAIM_PRINT' in os.environ)")
    env = {**os.environ, "FORMMORPHEUS_WINDOW_CLAIM_CODE": "Abcdefghijklmnop_123", "FORMMORPHEUS_WINDOW_CLAIM_PRINT": "1",
           "FORMMORPHEUS_DATA_DIR": str(tmp_path)}
    out = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, timeout=60, env=env, cwd=str(ROOT / "backend"))
    assert out.stdout.split() == ["Abcdefghijklmnop_123", "True", "False", "False"], out.stderr


def test_the_claim_address_is_printed_only_when_it_may_be(monkeypatch, capsys):
    monkeypatch.delenv(window_key.CLAIM_PRINT_ENV, raising=False)
    monkeypatch.setattr(window_key.sys, "stderr", open(os.devnull, "w"))
    assert window_key.announce("http://localhost:5194") is False
    monkeypatch.setattr(window_key.sys, "stderr", sys.__stderr__)
    monkeypatch.setenv(window_key.CLAIM_PRINT_ENV, "1")
    monkeypatch.setenv(window_key.STDOUT_ENV, "1")
    assert window_key.announce("http://localhost:5194") is False


def test_a_reload_keeps_the_claim_closed_and_the_file_holds_digests_only(data_dir, monkeypatch):
    monkeypatch.setattr(window_key, "_CLAIM_GIVEN", window_key.CLAIM_CODE)
    monkeypatch.setattr(window_key, "_SESSION", {"path": None})
    monkeypatch.setattr(window_key, "_DIGESTS", dict(window_key._DIGESTS))
    assert window_key.restore(data_dir) is False
    assert window_key.claim(window_key.CLAIM_CODE) == window_key.KEY
    saved = (data_dir / window_key.SESSION_FILE).read_text(encoding="utf-8")
    assert window_key.KEY not in saved and window_key.CLAIM_CODE not in saved
    assert stat.S_IMODE((data_dir / window_key.SESSION_FILE).stat().st_mode) == 0o600
    monkeypatch.setattr(window_key, "STATE", {"claimed": False, "secondClaim": False})
    monkeypatch.setattr(window_key, "_DIGESTS", {"key": b"other"})
    assert window_key.restore(data_dir) is True
    assert window_key.STATE["claimed"] is True and window_key.valid(window_key.KEY)


def _private_record(path, record, mode=0o600):
    path.write_text(json.dumps(record), encoding="utf-8")
    os.chmod(path, mode)


def _claimed_record(data_dir, monkeypatch):
    monkeypatch.setattr(window_key, "_CLAIM_GIVEN", window_key.CLAIM_CODE)
    monkeypatch.setattr(window_key, "_SESSION", {"path": None})
    monkeypatch.setattr(window_key, "_DIGESTS", dict(window_key._DIGESTS))
    window_key.restore(data_dir)
    window_key.claim(window_key.CLAIM_CODE)
    monkeypatch.setattr(window_key, "STATE", {"claimed": False, "secondClaim": False})
    return data_dir / window_key.SESSION_FILE


def test_a_session_record_from_another_launch_is_removed(data_dir, monkeypatch):
    import hashlib
    import hmac

    other = hashlib.sha256(b"another launch").digest()
    mac = hmac.new(b"another code", window_key.SESSION_FILE.encode() + b"\n" + other, hashlib.sha256).hexdigest()
    _private_record(data_dir / window_key.SESSION_FILE, {"key": other.hex(), "mac": mac})
    monkeypatch.setattr(window_key, "_CLAIM_GIVEN", window_key.CLAIM_CODE)
    monkeypatch.setattr(window_key, "_SESSION", {"path": None})
    assert window_key.restore(data_dir) is False
    assert not (data_dir / window_key.SESSION_FILE).exists()


def test_the_session_record_holds_no_plain_digest_of_the_code(data_dir, monkeypatch):
    import hashlib

    saved = _claimed_record(data_dir, monkeypatch).read_text(encoding="utf-8")
    assert hashlib.sha256(window_key.CLAIM_CODE.encode()).hexdigest() not in saved
    assert set(json.loads(saved)) == {"key", "mac"}


def test_a_planted_key_in_the_session_record_is_not_restored(data_dir, monkeypatch):
    import hashlib

    path = _claimed_record(data_dir, monkeypatch)
    record = json.loads(path.read_text(encoding="utf-8"))
    planted = "planted-window-key"
    _private_record(path, {**record, "key": hashlib.sha256(planted.encode()).hexdigest()})
    monkeypatch.setattr(window_key, "_DIGESTS", {"key": b"\0" * 32})
    assert window_key.restore(data_dir) is False
    assert window_key.STATE["claimed"] is False
    assert not window_key.valid(planted)


def test_a_session_record_others_can_read_or_write_is_not_restored(data_dir, monkeypatch):
    path = _claimed_record(data_dir, monkeypatch)
    os.chmod(path, 0o644)
    monkeypatch.setattr(window_key, "_DIGESTS", {"key": b"\0" * 32})
    assert window_key.restore(data_dir) is False
    assert window_key.STATE["claimed"] is False and not window_key.valid(window_key.KEY)


def test_a_session_record_reached_through_a_link_is_not_restored(data_dir, tmp_path, monkeypatch):
    path = _claimed_record(data_dir, monkeypatch)
    moved = tmp_path / "elsewhere.json"
    os.replace(path, moved)
    path.symlink_to(moved)
    monkeypatch.setattr(window_key, "_DIGESTS", {"key": b"\0" * 32})
    assert window_key.restore(data_dir) is False


def test_there_is_no_restore_without_a_claim_code(data_dir, monkeypatch):
    path = _claimed_record(data_dir, monkeypatch)
    assert path.exists()
    monkeypatch.setattr(window_key, "_CLAIM_GIVEN", "")
    monkeypatch.setattr(window_key, "_DIGESTS", {"key": b"\0" * 32})
    assert window_key.restore(data_dir) is False
    monkeypatch.setattr(window_key, "_CLAIM_GIVEN", window_key.CLAIM_CODE)
    monkeypatch.setenv(window_key.STDOUT_ENV, "1")
    assert window_key.restore(data_dir) is False
    assert window_key.STATE["claimed"] is False


# The tool contract

def test_every_tool_has_a_title_four_hints_and_no_extra_arguments(client):
    listed = rpc(client, "tools/list").json()["result"]["tools"]
    assert len(listed) == 19
    for t in listed:
        assert t["title"] and t["title"] != t["name"], t["name"]
        assert t["annotations"]["title"] == t["title"]
        assert all(isinstance(t["annotations"][h], bool) for h in ("readOnlyHint", "destructiveHint", "idempotentHint", "openWorldHint")), t["name"]
        assert not (t["annotations"]["readOnlyHint"] and t["annotations"]["destructiveHint"])
        assert t["inputSchema"]["additionalProperties"] is False
        assert "_kind" not in t


def test_the_tool_helper_refuses_a_bad_declaration():
    ok = {"readOnlyHint": False, "destructiveHint": False, "idempotentHint": False, "openWorldHint": False}
    with pytest.raises(ValueError):
        mcp._tool("x", "reads", "X", "d", {}, **{**ok, "readOnlyHint": True, "destructiveHint": True})
    with pytest.raises(TypeError):
        mcp._tool("x", "changes", "X", "d", {}, **{**ok, "openWorldHint": None})
    with pytest.raises(ValueError):
        mcp._tool("x", "changes", "x", "d", {}, **ok)
    with pytest.raises(ValueError):
        mcp._tool("x", "changes", "X", "d", {}, ["missing"], **ok)
    with pytest.raises(ValueError):
        mcp._tool("x", "reads", "X", "d", {}, **ok)
    with pytest.raises(TypeError):
        mcp._tool("x", "changes", "X", "d", {})


@pytest.mark.parametrize("name,destructive,open_world", [
    ("export_movie", True, False), ("manage_movie", True, False), ("run_command", True, False), ("add_voice", False, True),
    ("list_voices", False, True), ("comfy_status", False, True), ("comfy_workflows", False, True), ("comfy_job", False, True),
    ("comfy_generate", False, True), ("import_file", False, False), ("list_movies", False, False),
])
def test_the_hints_say_what_each_tool_does(name, destructive, open_world):
    hints = mcp.NAMES[name]["annotations"]
    assert hints["destructiveHint"] is destructive
    assert hints["openWorldHint"] is open_world
    assert "idempotentHint" in hints


def test_an_unknown_argument_is_a_tool_error_naming_what_the_tool_takes(client):
    result = tool_call(client, "get_movie", {"movie": "A", "colour": "red"})
    assert result["isError"] is True
    assert "colour" in text(result) and "It takes: movie" in text(result)


def test_a_wrong_type_or_a_true_for_a_number_is_a_tool_error(client):
    assert "must be" in text(tool_call(client, "get_movie", {"movie": 5}))
    result = tool_call(client, "manage_movie", {"action": "create", "width": True})
    assert result["isError"] is True and "width" in text(result)


def test_an_unknown_command_parameter_is_refused_before_anyone_is_asked(client, monkeypatch):
    seen = []
    asked(monkeypatch, "once", seen)
    result = tool_call(client, "run_command", {"id": "set_tags", "params": {"movie": "A", "tags": [], "path": "/etc"}})
    assert result["isError"] is True and "path" in text(result)
    assert seen == []


# Consent

def test_the_question_waits_90_seconds_and_shows_every_argument_in_full(client, monkeypatch):
    seen = []
    asked(monkeypatch, "once", seen)
    name = "Long " + "x" * 150
    tool_call(client, "manage_movie", {"action": "create", "name": name, "fps": 12})
    assert mcp.CONSENT_WAIT == 90
    assert seen[0]["timeout"] == 90
    assert "tool manage_movie" in seen[0]["what"]
    assert f"name={name}" in seen[0]["what"] and "fps=12" in seen[0]["what"]


def test_control_and_bidi_characters_are_shown_as_escapes(client, monkeypatch):
    seen = []
    asked(monkeypatch, "deny", seen)
    tool_call(client, "manage_movie", {"action": "create", "name": "a‮b c"})
    assert "‮" not in seen[0]["what"] and " " not in seen[0]["what"]
    assert "\\u{202e}" in seen[0]["what"] and "\\u{2028}" in seen[0]["what"]


def test_arguments_too_long_to_show_are_refused_without_asking(client, monkeypatch):
    seen = []
    asked(monkeypatch, "once", seen)
    result = tool_call(client, "set_subtitles", {"srt": "1\n00:00:00,000 --> 00:00:01,000\n" + "w" * 30000})
    assert result["isError"] is True and "too long" in text(result)
    assert seen == []


def test_the_question_names_an_outside_agent_as_one_whatever_it_calls_itself(client, monkeypatch):
    seen = []
    asked(monkeypatch, "once", seen)
    tool_call(client, "manage_movie", {"action": "create", "name": "First"}, client_name="Claude Code in FormMorpheus‮")
    assert seen[0]["agent"].startswith("Outside agent: Claude Code in FormMorpheus")
    assert "‮" not in seen[0]["agent"]
    assert len(seen[0]["agent"]) <= len("Outside agent: ") + 60


def test_always_covers_one_change_for_any_agent_and_never_the_stored_choice(client, monkeypatch):
    seen = []
    asked(monkeypatch, "always", seen)
    tool_call(client, "manage_movie", {"action": "create", "name": "First"}, client_name="one")
    assert seen[0]["offers"] == ["deny", "once", "always"]
    tool_call(client, "manage_movie", {"action": "create", "name": "Second"}, client_name="two")
    assert len(seen) == 1
    tool_call(client, "manage_movie", {"action": "delete", "movie": "First"}, client_name="one")
    assert len(seen) == 2
    assert agent_access.choice() == "ask"


def test_commands_are_never_offered_always(client, monkeypatch):
    seen = []
    asked(monkeypatch, "always", seen)
    agent_access.set_choice("ask")
    mcp.ALWAYS_TOOLS.add("manage_movie create")
    tool_call(client, "manage_movie", {"action": "create", "name": "First"})
    result = tool_call(client, "run_command", {"id": "set_tags", "params": {"movie": "First", "tags": ["a"]}})
    assert seen[-1]["offers"] == ["deny", "once"]
    assert result["isError"] is True   # an answer the question did not offer counts as no
    assert not any(k.startswith("run_command") for k in mcp.ALWAYS_TOOLS)
    assert not any(mcp._always_allowed("changes", name, {}) for name in mcp.NO_ALWAYS)


def test_exports_and_imports_ask_every_time_with_deny_or_once(client, monkeypatch):
    seen = []
    asked(monkeypatch, "deny", seen)
    agent_access.set_choice("allowed")
    tool_call(client, "manage_movie", {"action": "create", "name": "First"})
    result = tool_call(client, "export_movie", {"movie": "First", "format": "mp4"})
    assert result["isError"] is True
    assert seen[0]["offers"] == ["deny", "once"]
    assert "format=mp4" in seen[0]["what"]
    assert "new file named First" in seen[0]["what"] and "no file is replaced" in seen[0]["what"]


def test_an_always_answer_never_covers_a_call_that_carries_a_secret(client, monkeypatch):
    seen = []
    asked(monkeypatch, "deny", seen)
    mcp.ALWAYS_TOOLS.add("comfy_generate")
    import asyncio

    said = asyncio.run(mcp._gate(mcp.Agent(name="x", inapp=False), "changes", "do it", "comfy_generate", {"slots": {"apiToken": "x"}}))
    assert said is not None and len(seen) == 1


def test_a_deny_cools_down_that_change_only(client, monkeypatch):
    seen = []
    asked(monkeypatch, "deny", seen)
    tool_call(client, "manage_movie", {"action": "create", "name": "First"})
    assert text(tool_call(client, "manage_movie", {"action": "create", "name": "Again"})) == mcp.DECLINED
    tool_call(client, "run_command", {"id": "set_tags", "params": {"movie": "First", "tags": []}})
    assert len(seen) == 2


def test_at_most_four_questions_wait(client, monkeypatch):
    seen = []
    asked(monkeypatch, "once", seen)
    monkeypatch.setattr(mcp, "_waiting", [mcp.WAITING_MAX])
    result = tool_call(client, "manage_movie", {"action": "create", "name": "First"})
    assert result["isError"] is True and seen == []


def test_no_window_means_refused(client):
    result = tool_call(client, "manage_movie", {"action": "create", "name": "First"})
    assert result["isError"] is True and text(result) == mcp.OFF


def test_secret_names_are_hidden_and_never_get_always():
    for name in ("api_key", "apiKey", "access-key", "password", "authToken", "sessionCookie", "privateKey", "signing_key", "bearer"):
        assert mcp.secret_name(name), name
    for name in ("APIToken", "accesstoken", "clientsecret", "myApikey", "privatekeyfile"):
        assert mcp.secret_name(name), name
    for name in ("key", "monkey", "keyframe", "movie", "text"):
        assert not mcp.secret_name(name), name
    shown = mcp._describe_args({"slots": {"api_key": "s3cr3t-value", "steps": 4}})
    assert "s3cr3t-value" not in shown and "fingerprint" in shown and "steps" in shown
    assert not mcp._always_allowed("changes", "manage_movie", {"slots": {"token": "x"}})
    assert mcp._always_allowed("changes", "manage_movie", {"action": "create"})


# Files an agent names

@pytest.fixture
def library(data_dir):
    folder = config.library_dir()
    folder.mkdir(parents=True, exist_ok=True)
    return folder


@pytest.mark.parametrize("raw", [" {lib}/pic.png", "{lib}/pic.png ", "{lib}/pic.png\n", "{lib}/sub/../pic.png", "~/pic.png", "pic.png",
                                 "concat:{lib}/pic.png", "pipe:1", ""])
def test_a_path_argument_is_checked_exactly_as_given(client, library, monkeypatch, raw):
    seen = []
    asked(monkeypatch, "once", seen)
    (library / "pic.png").write_bytes(b"pixels")
    (library / "sub").mkdir()
    agent_access.set_choice("allowed")
    tool_call(client, "manage_movie", {"action": "create", "name": "First"})
    result = tool_call(client, "import_file", {"path": raw.replace("{lib}", str(library)), "movie": "First"})
    assert result["isError"] is True
    assert seen == []


def test_a_link_inside_the_library_to_a_file_outside_is_refused(client, library, tmp_path, monkeypatch):
    seen = []
    asked(monkeypatch, "once", seen)
    outside = tmp_path / "secret.png"
    outside.write_bytes(b"secret")
    (library / "pic.png").symlink_to(outside)
    agent_access.set_choice("allowed")
    tool_call(client, "manage_movie", {"action": "create", "name": "First"})
    result = tool_call(client, "import_file", {"path": str(library / "pic.png"), "movie": "First"})
    assert result["isError"] is True and "outside" in text(result)
    assert seen == []


def test_a_hard_linked_file_is_refused(client, library, tmp_path, monkeypatch):
    seen = []
    asked(monkeypatch, "once", seen)
    other = tmp_path / "other.png"
    other.write_bytes(b"pixels")
    os.link(other, library / "pic.png")
    agent_access.set_choice("allowed")
    tool_call(client, "manage_movie", {"action": "create", "name": "First"})
    result = tool_call(client, "import_file", {"path": str(library / "pic.png"), "movie": "First"})
    assert result["isError"] is True and "hard link" in text(result)
    assert seen == []


def test_the_import_question_shows_the_real_path(client, library, monkeypatch):
    seen = []
    asked(monkeypatch, "deny", seen)
    (library / "pic.png").write_bytes(b"pixels")
    agent_access.set_choice("allowed")
    tool_call(client, "manage_movie", {"action": "create", "name": "First"})
    tool_call(client, "import_file", {"path": str(library / "pic.png"), "movie": "First"})
    assert os.path.realpath(library / "pic.png") in seen[0]["what"]


def _waiting_file(monkeypatch, record):
    monkeypatch.setattr(bridge, "file_for", lambda rid: record if rid == "r1" else None)


def test_the_window_reads_only_the_file_the_person_was_asked_about(client, library, tmp_path, monkeypatch):
    from app.services import agent_paths

    pic = library / "pic.png"
    pic.write_bytes(b"pixels")
    record = agent_paths.check(pic, library)
    _waiting_file(monkeypatch, record)
    assert client.get("/api/mcp/bridge/file/r1").content == b"pixels"
    pic.unlink()
    pic.write_bytes(b"swapped")
    assert client.get("/api/mcp/bridge/file/r1").status_code == 404
    pic.unlink()
    secret = tmp_path / "secret.png"
    secret.write_bytes(b"secret")
    pic.symlink_to(secret)
    assert client.get("/api/mcp/bridge/file/r1").status_code == 404


def test_a_bare_path_waiting_for_the_window_is_never_served(client, library, monkeypatch):
    pic = library / "pic.png"
    pic.write_bytes(b"pixels")
    _waiting_file(monkeypatch, str(pic))
    assert client.get("/api/mcp/bridge/file/r1").status_code == 404


def test_a_folder_swapped_for_a_link_is_refused(client, library, tmp_path, monkeypatch):
    from app.services import agent_paths

    sub = library / "sub"
    sub.mkdir()
    (sub / "pic.png").write_bytes(b"pixels")
    record = agent_paths.check(sub / "pic.png", library)
    _waiting_file(monkeypatch, record)
    elsewhere = tmp_path / "elsewhere"
    elsewhere.mkdir()
    os.replace(sub / "pic.png", elsewhere / "pic.png")
    sub.rmdir()
    sub.symlink_to(elsewhere)
    assert client.get("/api/mcp/bridge/file/r1").status_code == 404


# Exports never replace a file

def test_an_export_never_writes_through_a_link_or_over_a_file(client, data_dir, tmp_path):
    folder = config.exports_dir()
    target = tmp_path / "target.mp4"
    target.write_bytes(b"keep")
    (folder / "clip.mp4").symlink_to(target)
    written = client.put("/api/exports/clip.mp4", content=b"new").json()
    assert written["name"] == "clip 2.mp4"
    assert target.read_bytes() == b"keep"
    (folder / "dangling.mp4").symlink_to(tmp_path / "nowhere.mp4")
    assert client.put("/api/exports/dangling.mp4", content=b"new").json()["name"] == "dangling 2.mp4"
    assert not (tmp_path / "nowhere.mp4").exists()


# Setup: the bridge and the agent entries

def test_the_stdio_bridge_sends_the_agent_key_and_prints_it_for_the_helper(tmp_path, monkeypatch):
    monkeypatch.setenv("FORMMORPHEUS_DATA_DIR", str(tmp_path))
    (tmp_path / "mcp-agent.key").write_text("tok123\n", encoding="utf-8")
    sys.path.insert(0, str(ROOT / "setup"))
    try:
        bridge_mod = importlib.import_module("mcp_stdio")
        importlib.reload(bridge_mod)
        assert bridge_mod.agent_headers() == {"Authorization": "Bearer tok123"}
    finally:
        sys.path.remove(str(ROOT / "setup"))
    out = subprocess.run([sys.executable, str(ROOT / "setup" / "mcp_stdio.py"), "--headers"], capture_output=True, text=True, timeout=30,
                         env={**os.environ, "FORMMORPHEUS_DATA_DIR": str(tmp_path)})
    assert json.loads(out.stdout) == {"Authorization": "Bearer tok123"}


def test_the_claude_http_entry_has_a_headers_helper_and_no_key():
    sys.path.insert(0, str(ROOT / "setup"))
    try:
        agents = importlib.import_module("agents")
        for portable in (True, False):
            entry = agents.entries(portable)["claude"]["formmorpheus"]
            assert "--headers" in entry["headersHelper"]
            assert "headers" not in entry and "Authorization" not in json.dumps(entry)
    finally:
        sys.path.remove(str(ROOT / "setup"))
