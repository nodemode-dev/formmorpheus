# Manual: the Assistant and agents

FormMorpheus works with AI in two ways: the **Assistant**, which turns your words into FormMorpheus's own menu commands, and **outside agents** (Claude Code, Codex, OpenCode, Grok Build, Cursor, Antigravity) that work on your movies through MCP. The developer side is on [[Agents]]; the long form is "Agents" in `docs/MANUAL.md`.

## The Assistant

1. Preferences, **Providers**: pick a provider and a model, and save its key (see [[Manual-Preferences]]).
2. Tick **Turn on the Assistant**.
3. Window, **Assistant** opens its tab in the terminal panel. Say what you want done. It runs the app's menu commands one at a time in the open window, so you see each change, and each is an ordinary undo step.

## Outside agents

An outside agent is a program on your computer that talks to FormMorpheus's MCP server.

**What an agent can do.** Read the version, the library and what your ffmpeg encodes, list and read movies, take a movie's picture, list characters, voices and subtitles, and the Comfy server's state. With your yes it can create, rename, duplicate, delete and restore movies (`manage_movie`), export, import a file, add a character, speak an AI voice, set subtitles, generate with Comfy, move and retime content, and run a menu command. Agents work only on FormMorpheus's own data: the library, Characters, Recently Deleted, Exports and fonts.

**The Outside agents setting** (Preferences, Agents):

| Choice | What happens |
|---|---|
| Ask | Reads work. A change asks you in the window first; with no window open it is refused. |
| Allowed | Changes to the library go ahead; an export, an import and the other window actions still ask. |
| Blocked | Every agent is refused, the terminal panel's included. |

**The question in the window.** A box names the agent and shows every value it sent. **Deny** (or Escape) refuses and refuses the same kind of change for 2 minutes; **Allow once** lets this one through; **Always allow this change, for any outside agent, until FormMorpheus restarts** stops asking for that kind. A click within a second of the box appearing is ignored, and an unanswered box closes after 90 seconds with nothing done.

## Connecting a client

1. Start FormMorpheus (the app, or `./formmorpheus` from source).
2. Preferences, **Agents**, **Connect a Client** shows the **MCP address** (`http://127.0.0.1:<port>/mcp`; 9494 from source, the desktop app tries 9496 first) and the stdio command `./formmorpheus mcp` (`formmorpheus.bat mcp` on Windows).
3. Or run `./formmorpheus agents install` in the FormMorpheus folder: it writes the entry for Claude Code and Grok Build (one shared file), Codex and Cursor in that folder and in the folder you ran it from, and Antigravity's and OpenCode's entries in your home folder.
4. Open the client, approve the `formmorpheus` server, and try "List my movies and export the newest as MP4". The export asks in the window.

## The terminal panel

Window, **Terminal** (Ctrl+\`). The plus button opens a shell; **Claude Code** (Shift+Ctrl+\`) opens Claude Code; Codex, OpenCode, Grok Build, Cursor, Antigravity and Ollama get a button when they are installed, and **Install Agent Program** installs a missing one with its maker's install line. Type a request in the line at the foot to open Claude Code with your words, the movie, the frame and the selection. The side button moves the panel right or back to the bottom. Closing FormMorpheus ends every tab.

## On Android and the iPad

On Android the panel has three tabs: the Assistant, **Termux Agents** (Claude Code, Codex, OpenCode or Grok Build installed in Termux, started there once you allow FormMorpheus to run commands in Termux) and **Ollama** by its address. There are no terminals inside the app. The iPad has no terminal panel and no outside agents. See [[Manual-Desktop-Android-and-iPad]].

Related: [[User-Manual]] · [[Agents]]
