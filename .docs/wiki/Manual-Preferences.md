# Manual: Preferences

Open Preferences with Ctrl+, (Edit, **Preferences...**). The pages sit in a rail on the left; each page's groups fold under their heading. Labels below are the ones the window shows (`frontend/src/ui/settings-dialog.ts` and the pages beside it).

## General

| Group | Settings |
|---|---|
| Startup | Show Home screen at launch · Show Home screen when the last movie closes · Show What's New |
| Theater | Theater layout: Gallery (a wall of posters) or Library (filter and sort, and each movie's kind and age) |
| New movies | New movies open in: Dream or Frames |
| Symbols | Button symbols (adds Button to the symbol types) |
| Saving | Autosave every: a safety interval. Every step is written to the movie in the Theater within a moment; this writes it again in case a write was missed. |
| Applications Menu | Add to the applications menu (AppImage), shown only in the Linux AppImage |
| Settings Storage | Settings folder and Library folder (read-only paths to copy), and a button to move the library. On Android and the iPad, a sentence that says where your files are |
| Reset | Reset All Preferences (movies and the library are kept) |

## Interface

| Group | Settings |
|---|---|
| Theme | The Form family's 26 themes, then 13 more looks (right-click one to favorite it), Accent, Accent intensity (%), Match System Appearance, Light theme, Dark theme. Theme and accent are shared with the other Form apps on the device. |
| Language, Text and Scale | Language (30 languages), Text size, Interface size (50% to 200%; also View, Interface Size) |
| Motion and Notices | Animations · Notice time |
| Performance | GPU compositing: the Stage and exports are drawn on the graphics card only when it is faster and gives the same picture as the processor. Without WebGL 2 the processor draws everything. |

## Timeline

| Group | Settings |
|---|---|
| History | Undo steps (saved inside the movie file) · Recent undo steps (%) · Undo and Redo buttons on the Stage |
| Keyboard | Opens Keyboard Shortcuts to see and change every key |
| Playhead | Scrub speed (Precise, Medium, Fast) · When you pick from a list, the Playhead (Moves to it when it is not on the Stage, Always moves to its middle, Stays where it is) |
| Gestures | Two-finger tap undoes and three-finger tap redoes · Rotate the Stage with pinch zoom · A second finger held while dragging snaps (Shift) and Free Trims (Alt) · Touch and hold opens the context menu · Multi-select with finger · Pen hover scrubs the Timeline · Rotate while performing with a twisting pen · Pen button plays and pauses · Paint with finger |
| Editing | Ask before deleting content · Snap Stage drags to the frame without Shift · Show tips |

## Pen and Tablet

A **Test pad** that shows the pressure, tilt, twist and rate your pen sends (Clear pad, Save for this pen, Forget saved pen, Forget readings); **Pressure** (Minimum and Maximum pressure, Pressure smoothing, Use pressure from the mouse, Tilt shapes the brush, Palm rejection); **Pen buttons** (Eraser end, Barrel button 1 and 2); and an **Apple Pencil** group on the iPad.

## Video Tools (desktop)

Which ffmpeg FormMorpheus uses and what it can encode. **Download ffmpeg** fetches the family's LGPL build on request; **Remove** takes it away again. ProRes, ProRes 4444 and HEVC export need it.

## Comfy (desktop)

**Comfy server address**, **Test** (Connected, or the reason it is not), **Sign-in key** with **Save key** and **Forget key**. The key goes to the keychain, never the settings file. See [[Manual-Sound-Voice-and-Text]].

## Providers (desktop)

The language model the Assistant talks to: OpenCode, OpenCode Go, Anthropic, OpenAI, xAI, Google, OpenRouter, Ollama, LM Studio, or **Add Your Own Provider** (a name and the address of an OpenAI-compatible server). Each has a model (type one, or **List Models**) and a key (**Paste a key**, **Save Key**, **Forget Key**). Keys go to the system keychain, or where there is none to an encrypted file only you can read. **Turn on the Assistant** switches the Assistant on; it is off until you do.

## Agents (desktop)

| Group | Settings |
|---|---|
| Outside Agents | Outside agents: Ask, Allowed or Blocked (see [[Manual-Assistant-and-Agents]]) |
| Connect a Client | MCP address `http://127.0.0.1:<port>/mcp` and Standard input and output `./formmorpheus run mcp` |
| Terminal | Open the Terminal Panel |
| Agent Dock | Show agent dock tour again. The tour shows by itself only the first time the panel is opened with a movie open |

The iPad has no Video Tools, Comfy, Providers or Agents page.

Related: [[User-Manual]] · [[Manual-Menus-and-Shortcuts]]
