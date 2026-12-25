---
name: android-providers-menus
description: "FormMorpheus for Android (android/, setup/build_android, backend/formmorpheus_android.py), the language model providers and the Assistant (Preferences, Providers), the agent dock's programs on each system (OpenCode, Grok Build, Ollama, Termux agents), the key store, and the titlebar and menus per system. Use when building or changing the Android app, adding a provider, wiring the Assistant, touching the dock's program list, keys, or the titlebar, the Window menu or macOS's menu bar."
---

# Android, providers and menus

## Android

- `setup/build_android [VERSION]` writes `release-dist/formmorpheus-VERSION-android-arm64.apk`: the window built by Vite, the engine staged for Chaquopy (Python 3.13), `setup/android_wheels.py` building pydantic-core for arm64, `setup/notices_android.py` writing the APK's notices. minSdk 34, arm64-v8a only. The release key comes from `FORMAI_ANDROID_KEYSTORE`, `FORMAI_ANDROID_KEYSTORE_PASSWORD`, `FORMAI_ANDROID_KEY_ALIAS` and `FORMAI_ANDROID_KEY_PASSWORD`; the debug key otherwise.
- `backend/formmorpheus_android.py` starts the engine in the app's process with `FORMMORPHEUS_PLATFORM=android`, on the loopback port it had last time (`window-port.txt`) or on a new one when that is taken; `app/core/config.py` reads the platform as `config.ANDROID`. `app/services/window_store.py` keeps the window's settings for the case that the port changed. Terminals, agent programs, FFmpeg and the built-in voice answer that they are not available there.
- The window reads `window.__FORM_PLATFORM__` (`{os: "android", form}`): `index.html` sets `data-platform` and `data-form` before the first paint, `platform/android.ts` is the files adapter (exports go to the engine's outbox, then Android's save sheet through the `FormmorpheusAndroid` bridge; `files.download` answers the saved name or an empty string, so say "saved" only with a name), `platform/android-shell.ts` takes files handed over by other apps. `styles/android.css` keeps every top-level menu in one row that scrolls sideways.
- `Termux.kt`, `EngineProvider.kt` and `SecretKey.kt` are the family's shared copies; only the package line changes. Never edit them here.

## Providers and the Assistant

- `backend/app/services/providers.py` holds the nine presets (OpenCode at `https://opencode.ai/inference/openai/v1`, OpenCode Go, Anthropic, OpenAI, xAI, Google, OpenRouter, Ollama, LM Studio) and your own entries, stored in `settings.json` under `providers`, with `assistant.enabled` false by default. OpenCode picks `/responses` for `gpt-` models, `/messages` for Anthropic-native ones, chat completions otherwise.
- `backend/app/routers/assistant.py` serves `/api/providers` and `/api/assistant`. The window (`ui/assistant.ts`) sends its menu commands as the tools and runs the commands the model asks for itself; risky commands are left out.

## Keys

- `backend/app/core/form_secrets.py` is the family's key store, copied unchanged; `app/core/keys.py` configures it once per engine. The system keychain first; only without one an AES-GCM file `secrets.sealed` (0600) in the data folder, its key in the user config folder. On Android the key comes from the Android Keystore. A store that will not open is reported, never read as empty.

## The agent dock

- Desktop: Claude Code, Codex, OpenCode, Grok Build, Cursor, Antigravity and Ollama, found by `app/services/agent_lookup.py` (the family's copy) with the extra programs registered at run time by `app/services/agent_extra.py`. OpenCode tabs get `opencode.json` with the `formmorpheus_tab` remote MCP entry in their own folder.
- Android: the Assistant, Termux agents (only those Termux reports on its PATH, or the two setup steps) and Ollama by its address.

## Titlebar and menus

- Linux and Windows: FormMorpheus's own titlebar (icon, menus, the movie's name, window buttons, resize edges on Linux), decided by `src-tauri/src/titlebar.rs` before the window is built. Linux has View, Use the Desktop's Titlebar.
- macOS: the menus only in the menu bar (`ui/native-menu.ts`); no menu row is drawn in the window.
- One command list (`ui/commands.ts`) feeds the menus, the shortcuts, Search Commands and the Assistant. The menus are File, Edit, Movie, Content, View, Window and Help.
