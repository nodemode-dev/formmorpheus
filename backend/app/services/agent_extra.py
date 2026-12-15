"""The agent programs FormMorpheus lists beyond the shared finder's own table (OpenCode and Ollama), the Grok Build
label, and the second program names of Cursor and Antigravity, added to the finder at run time so its file stays the
family's copy, unchanged. Called once by app/services/claude_code.py, before any program is looked up."""

TITLES = {"claude": "Claude Code", "codex": "Codex", "opencode": "OpenCode", "grok": "Grok Build", "cursor": "Cursor",
          "antigravity": "Antigravity", "ollama": "Ollama"}


def register(lookup) -> None:
    if "opencode" in lookup.PROGRAMS and lookup.PROGRAMS["grok"]["title"] == TITLES["grok"]:
        return
    lookup.register("opencode", TITLES["opencode"], ("opencode",), setting="opencodeBin", install="curl -fsSL https://opencode.ai/install | bash",
                    install_windows="npm install -g opencode-ai", home=(".opencode/bin",), windows=("home:.opencode/bin",))
    lookup.register("ollama", TITLES["ollama"], ("ollama",), setting="ollamaBin", install="curl -fsSL https://ollama.com/install.sh | sh",
                    install_windows="irm https://ollama.com/install.ps1 | iex", windows=("local:Programs/Ollama",),
                    mac_files=("Ollama.app/Contents/Resources/ollama",))
    lookup.PROGRAMS["grok"]["title"] = TITLES["grok"]
    lookup.PROGRAMS["cursor"]["names"] = (*lookup.PROGRAMS["cursor"]["names"], "cursor")
    lookup.PROGRAMS["antigravity"]["names"] = (*lookup.PROGRAMS["antigravity"]["names"], "antigravity")
