# Getting started

## Download the app

Most people should install the app, not run the source. Every build is compiled and released by formcompiler; this repository holds the source.

| Platform | Get it |
|---|---|
| macOS | https://formai.tools/get/formmorpheus/macos (a `.dmg`) |
| Windows | https://formai.tools/get/formmorpheus/windows (an `.msi` or setup `.exe`) |
| Linux | https://formai.tools/get/formmorpheus/linux (`.deb`, AppImage or `.rpm`) |
| Android | The `formmorpheus-X.Y.Z-android-arm64.apk` on the release, when formcompiler's experimental Android extra built one: Android 14 or later, arm64 only. Allow installs from your browser or file manager, then open the APK. Not tested on a device by this repository's checks; see [[Android]]. |
| iPad | Build it yourself on a Mac with Xcode: `./formmorpheus ios`, see `docs/ios/BUILD.md` |

Every release is listed at https://github.com/nodemode-dev/formcompiler/releases?q=formmorpheus-v (look for `formmorpheus-vX.Y.Z`).

## Requirements

Node 20.19 or newer (or 22.12), and Python 3.12 or newer. Desktop builds also need Rust (https://rustup.rs). `./formmorpheus doctor` checks all of it.

## macOS and Linux

```shell
chmod +x formmorpheus_oc_install formmorpheus
./formmorpheus_oc_install
./formmorpheus
```

## Windows

```shell
formmorpheus_oc_install.bat
formmorpheus.bat
```

## Commands

| Command | What it does |
|---|---|
| `./formmorpheus` | boots the engine and the interface together |
| `./formmorpheus install` | installs the backend and the frontend |
| `./formmorpheus backend` | the engine only |
| `./formmorpheus frontend` | the interface only |
| `./formmorpheus build` | production build into `frontend/dist` |
| `./formmorpheus serve` | serves the built interface from the engine on 9494 |
| `./formmorpheus freeze` | freezes the engine for the desktop app |
| `./formmorpheus desktop dev` | the desktop app against the dev servers |
| `./formmorpheus desktop build` | builds the installers, same as `./build_app` |
| `./formmorpheus doctor` | checks the toolchain, installs and ports |
| `./formmorpheus install-desktop` | installs what the desktop build needs |
| `./formmorpheus lint` | `setup/lint_text`: no em dash, emoji, trailers or other vendors' names |
| `./formmorpheus test` | runs the interface and engine tests |
| `./formmorpheus agents install` | writes the MCP entries for the agent clients (see [[Agents]]) |
| `./formmorpheus run mcp` | the MCP bridge over standard input and output (`mcp` does the same; `run mcp --check` says whether it answers) |
| `./formmorpheus ios` | builds the iPad app on a Mac with Xcode |
| `./formmorpheus clean` | removes build output (`--all` adds the venv and node_modules) |
| `setup/build_android` | builds the Android APK (Linux or macOS; see [[Android]]) |

On Windows each command is `formmorpheus.bat <command>`; the scripts in `setup/` have batch-file twins where Windows needs them. `./build_app` (`build_app.bat` on Windows) is the desktop build on its own.

## Ports

| Service | URL |
|---|---|
| Interface | http://localhost:5194 (Vite, local only, proxies `/api`) |
| Engine | http://127.0.0.1:9494 (FastAPI, local only) |

## Configuration

Everything is set through environment variables in the shell; no `.env` file is read.

| Variable | What it does |
|---|---|
| `FORMMORPHEUS_DATA_DIR` | the folder for the library, settings, exports and logs |
| `FORMMORPHEUS_LIBRARY_DIR` | the movie library alone, when it should live elsewhere |
| `FORMMORPHEUS_FFMPEG` | the ffmpeg program to use for ProRes, HEVC and MP3 |
| `FORMMORPHEUS_PORT` | the engine's port (9494 from source; the desktop app picks its own) |
| `FORMMORPHEUS_PORTABLE` | `1` keeps the data beside the app |
| `FORMMORPHEUS_SAFE_GRAPHICS` | Linux desktop: `1` or `2` for graphics drivers that draw wrongly |
| `FORMMORPHEUS_DEV_URL` | a debug desktop build loads this page instead of the engine's |
| `FORMMORPHEUS_BACKEND_PORT` | the engine port the Vite server proxies `/api` and `/mcp` to |
| `FORMMORPHEUS_NO_SHELL` | `1` lets a frozen engine serve the page in a browser without the app |
| `FORMMORPHEUS_CLAUDE_BIN`, `FORMMORPHEUS_CODEX_BIN`, `FORMMORPHEUS_CURSOR_BIN`, `FORMMORPHEUS_ANTIGRAVITY_BIN`, `FORMMORPHEUS_GROK_BIN` | the path of that agent program, when it is installed but not found |
| `FORMMORPHEUS_AGENT_DIR` | the folder the agent tabs work in (default `Agent` in the data folder) |
| `FORMMORPHEUS_MCP_URL` | where `./formmorpheus mcp` finds the engine's `/mcp` |
| `FORMMORPHEUS_MCP_AUTOSTART` | `0` stops `./formmorpheus mcp` from starting an engine when none answers |

The engine listens on 127.0.0.1 only. `CLAUDE.md` lists the build variables and the ones the app sets for its own engine.

## First movie

Open the Home screen, choose New movie, add a Drawing from the Create button, and press Space. The manual walks through the rest.
