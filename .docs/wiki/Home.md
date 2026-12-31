# formmorpheus

The animation studio of the form family: a Stage over a Timeline, where you arrange drawings, flipbooks, pictures, text, video and sound on tracks, draw frame by frame, set keyframes, or perform a move live and let the app record it. It runs offline with no account. A vanilla TypeScript window holds and draws the movie, a local FastAPI engine keeps the library, exports and recovery copies and serves MCP to agents, and a Tauri 2 shell makes it a desktop app; the same window and engine run on Android in a Kotlin shell and on the iPad in a Swift shell.

**Current version:** v1.16.0 · **Stack:** vanilla TypeScript and Vite, Python 3.12 and FastAPI, Tauri 2 (Rust), Kotlin and Chaquopy on Android, Swift on the iPad · **Platforms:** macOS, Windows, Linux, Android (experimental), iPad (build it yourself), web (development)

## Status at a glance

| Area | State |
|---|---|
| Desktop app on macOS, Windows and Linux | Stable, released through formcompiler; the Linux package was driven end to end for v0.87.0 |
| Stage, Timeline, Compose, Keyframe, Perform, Draw and Paint, Vector drawings, characters, scenes, export | Stable, in daily use |
| Objects panel grouping, drag and drop, folds, base layer Eye and Lock (v0.88.0) | Released; not driven by hand on a pen or touch device |
| Panel folds, edge sizers, drag bars, ruler pen slide, Dream tools column (v0.88.0) | Released; not tried on a pen or touch device |
| Bones bound one by one (v1.8.0), Mesh (v1.9.0 to v1.15.0), Warp, Distort and Mesh on the paths of drawings, shapes and groups (v1.15.1), the Parent view of the Schematic (v1.12.0) | Working |
| Reference fills, the Flipbook strip's Playhead and splits, floating Brushes and Drawing Layers (v1.16.0) | Working; not tried with a pen |
| Agents over MCP, terminal panel, Assistant | Working on the desktop |
| Android APK | **Experimental**: built by formcompiler's extra, not run on a device by any check here · see [[Android]] |
| iPad app | Built and run by the owner on one iPad Pro; no App Store version |
| Tests | `frontend/tests/` and `backend/tests/` run in CI; no new tests unless the owner asks |

## Where to go

- **Using the app:** [[User-Manual]], then [[Manual-Screen-and-Panels]] · [[Manual-Animating]] · [[Manual-Drawing]] · [[Manual-Characters-and-Scenes]] · [[Manual-Sound-Voice-and-Text]] · [[Manual-Files-and-Export]] · [[Manual-Menus-and-Shortcuts]] · [[Manual-Preferences]] · [[Manual-Assistant-and-Agents]] · [[Manual-Desktop-Android-and-iPad]]. The full manual is `docs/MANUAL.md`, also the Help window in the app (F1).
- **Getting it running:** [[Getting-Started]]
- **How it is built:** [[Architecture]], then [[Engine]], [[Paint-Core]], [[Media-and-Export]], [[Desktop]], [[Android]] and [[Agents]] (the MCP server, the Outside agents choice and the terminal panel)
- **Changing it:** [[Contributing]] (the code rules), [[Development-Workflow]] (conventions and CI), [[Releasing]], `.docs/BRANCHING.md`
- **Something broke:** [[Troubleshooting]]

## What it does

- Tracks of content on a Timeline: drawings, flipbooks, pictures, text, video, sound and groups
- Compose, Keyframe and Perform modes
- Draw & Paint with several hundred brushes in libraries, layers, select, transform and filters
- Flipbooks with onion skins, row masks and a mini preview
- A Build panel with seven tabs: characters, actions, starter scenes and scenes of your own, 49 props, 13 scene effects, Create and Camera
- Characters that turn to four views and walk to a spot, scenes on the Timeline, camera moves and per-track depth
- Warp, Distort and Mesh keys, recorded by hand or in Perform
- Bones for drawings, layers and shapes, each bone with its own way of holding them
- Draw & Paint layer groups and masks, an eyedropper loupe and canvas rotate
- An optional GPU compositor that is used only when it is faster and matches the processor
- Export to MP4, WebM, MOV, GIF and frames, and to ProRes and HEVC through your own ffmpeg
- Movies saved as `.fmo` with their full undo history
- 30 interface languages (English and 29 more)

## Stack

Vanilla TypeScript and Vite, Python and FastAPI, Tauri 2. Licensed Apache-2.0.

## Editing this wiki

The source of truth is `.docs/wiki/` in this repository. Edit the pages there on a `docs/*` branch (or with the code they describe) and merge through a pull request. The `wiki` workflow (`.github/workflows/wiki.yml`) publishes the folder to the GitHub wiki on every push to `main` that touches it, and can be run by hand. Direct edits in the GitHub wiki UI are overwritten by the next publish, so keep changes in the repository. The GitHub wiki must have one page created by hand once before the first publish; until then the workflow stops and says so.

Changing a subsystem's contract means changing its page in the same pull request.

Formatting rules for every page: no emoji, and no em dash (use the interpunct `·`, a comma, a colon or parentheses). Versions are written `v0.88.0`, times in US Eastern.
