"""The shared finder refuses text the Windows command interpreter would change (agent_lookup 1.1.0). That refusal is the
person's to fix, so the open routes answer 409 with its words, as they do for a program that is not installed."""

import pytest

from app.services import agent_lookup, agent_programs, claude_code, terminal


@pytest.fixture
def refusing(monkeypatch):
    monkeypatch.setattr(terminal, "heard_on", lambda port: None)
    monkeypatch.setattr(terminal, "available", lambda: True)

    def refuse(*args, **kwargs):
        agent_lookup.cmd_safe(["C:\\npm\\claude.cmd", "Tom & Jerry"])

    monkeypatch.setattr(claude_code, "open_tab", refuse)
    monkeypatch.setattr(agent_programs, "open_tab", refuse)


def test_claude_open_answers_409_with_the_refusal(client, refusing):
    res = client.post("/api/agent/claude/open", json={"prompt": "Tom & Jerry"})
    assert res.status_code == 409
    assert "standard input or a file" in res.json()["detail"]


def test_another_agent_open_answers_409_with_the_refusal(client, refusing):
    res = client.post("/api/agent/codex/open", json={})
    assert res.status_code == 409
    assert "command interpreter" in res.json()["detail"]


def test_the_refusal_is_an_os_error_with_a_plain_message():
    with pytest.raises(OSError) as caught:
        agent_lookup.cmd_safe(["C:\\npm\\claude.cmd", "50%"])
    assert isinstance(caught.value, agent_lookup.CommandLineRefused)
    assert "standard input or a file" in str(caught.value)
