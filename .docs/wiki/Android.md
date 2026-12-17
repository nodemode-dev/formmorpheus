# Android

FormMorpheus for Android is the desktop's window and engine in a Kotlin shell: Chaquopy runs the engine's Python inside the app on a free 127.0.0.1 port, and an Android WebView shows the window from it. It installs on Android 14 (API 34) or later, arm64 only. formcompiler builds it as an **experimental** extra; a failed Android build does not block a release, and no check in this repository runs the APK on a device or an emulator. Treat everything below as built but **untested on hardware** until someone with a device reports back.

## Layout

| Path | What lives there |
|---|---|
| `setup/build_android` | Builds the APK into `release-dist` as formmorpheus-VERSION-android-arm64.apk |
| `setup/android_wheels.py` | Builds the Android wheels no index publishes (pydantic-core, with Rust and the NDK) |
| `setup/notices_android.py` | The third-party notices for what the APK carries |
| `backend/formmorpheus_android.py` | The engine's entry point; Chaquopy calls `start()` from `Engine.kt` |
| `backend/requirements_android.txt` | The engine's pinned Python packages for Android |
| `android/app/build.gradle.kts` | minSdk 34, targetSdk and compileSdk 35, `arm64-v8a`, Chaquopy with Python 3.13 |
| `android/app/src/main/java/ai/nodemode/formmorpheus/MainActivity.kt` | The WebView, the form factor, files in and out, and the `FormmorpheusAndroid` bridge (save, share, the Termux steps) |
| `android/app/src/main/java/ai/nodemode/formmorpheus/Engine.kt` | Starts the engine, publishes its address for other Form apps, clears it when the engine stops |
| `android/app/src/main/java/ai/nodemode/formmorpheus/Files.kt` | Files in from `content:` addresses into the app's Inbox folder (1 GB cap), files out from its Outbox folder |
| `android/app/src/main/java/ai/nodemode/formmorpheus/SecretKey.kt` | The family's data key, wrapped by an Android Keystore key |
| `android/app/src/main/java/ai/nodemode/formmorpheus/Termux.kt`, `EngineProvider.kt` | The family's shared Termux and engine-provider files |
| `frontend/src/platform/android.ts` | The window's Android adapter: files leave through the outbox and the bridge; Pen Link, the folder picker, MP3 and the conversions are off |
| `frontend/src/ui/android-dock.ts` | The terminal panel's Android tabs (Assistant, Termux Agents, Ollama) |
| `android/README.md`, `android/HASHOUT_LOG.md` | The shell's notes and decisions |

## Building the APK

```shell
setup/build_android [VERSION]
```

VERSION defaults to the one in `src-tauri/tauri.conf.json`. The script needs Java 17, the Android SDK (`ANDROID_SDK_ROOT` or `ANDROID_HOME`), Node 22, Python 3.13 as `python3.13` (Chaquopy's build Python must match the app's) and Rust with the `aarch64-linux-android` target. It installs NDK 28.2.13676358 unless `NDK_HOME` names one. Its five steps: build the window (`npm run build`), build the Android wheels, stage the engine and the window for Chaquopy, write the notices, and run Gradle's `assembleRelease`.

Signing uses the family's release key when `FORMAI_ANDROID_KEYSTORE`, `FORMAI_ANDROID_KEYSTORE_PASSWORD`, `FORMAI_ANDROID_KEY_ALIAS` and `FORMAI_ANDROID_KEY_PASSWORD` are set (formcompiler holds them), and Android's debug key otherwise. Run it under `flock` on a shared build machine; it is a heavy build.

In a release, formcompiler runs `setup/build_android "$FORMCOMPILER_VERSION"` on `ubuntu-24.04` as its experimental `android` extra (the formmorpheus entry in formcompiler's apps folder).

## How it works

1. `MainActivity` starts `Engine`, which loads `backend/formmorpheus_android.py` through Chaquopy. The data key is unwrapped from the Keystore and handed to Python as bytes; Kotlin zeroes its copy. No key file is written.
2. The engine serves on a free loopback port in a thread of the app's process, with its data in the app's private storage (`FORMMORPHEUS_DATA_DIR` set to `Formmorpheus` there, `FORMMORPHEUS_PLATFORM=android`).
3. The WebView loads the window from that port. The shell sets `window.__FORM_PLATFORM__` (desktop on a window at least 1024 dp wide with a mouse, tablet from 600 dp, phone below) before the page starts.
4. **Saving.** Every save and export goes through `handOver` in `frontend/src/platform/android.ts`: the file is written to the outbox through `/api/save-to/file`, then `FormmorpheusAndroid.save` opens Android's save sheet with ACTION_CREATE_DOCUMENT, and the chosen document is written. `share` opens Send (ACTION_SEND) with a FileProvider address instead.
5. **Opening.** Open with and Share bring `content:` addresses only; `file:` is refused. A `.fmo` opens; pictures, video and sound import into the open movie.

## What works and what does not

| Area | On Android |
|---|---|
| Drawing, animating, characters, scenes, subtitles, browser-encoded exports | The same code as the desktop window; not tested on a device |
| Saving and exporting | Android's save sheet (ACTION_CREATE_DOCUMENT) or Send |
| Assistant | Yes, with a provider |
| Agents | Termux Agents: Claude Code, Codex, OpenCode or Grok Build installed in Termux, started there once the person allows FormMorpheus to run commands in Termux. Ollama by its address. |
| Terminals and agent programs in the app | No |
| FFmpeg exports (ProRes, HEVC), MP3, sound and picture conversions | No; the engine starts no program on Android, so nothing goes into `jniLibs` |
| Built-in voice | No; a voice app on the network and online voices work |
| Pen Link, Save to a chosen folder | No |
| The v0.88.0 pen and touch panels | Built for pointer events, which the WebView supports; not tried on a device |

## Gotchas

- Chaquopy's build Python must be the same minor version as the app's (3.13), or the build stops.
- pydantic-core has no Android wheel on an index; `setup/android_wheels.py` builds it with maturin and the NDK. A new pydantic-core pin means a new wheel build.
- A key that will not unwrap stops the engine's start with its own sentence; nothing is replaced.
- The engine provider answers only callers signed with the same key, so a debug-signed build cannot share an engine with release-signed Form apps.

Related: [[Architecture]] · [[Desktop]] · [[Releasing]] · [[Manual-Desktop-Android-and-iPad]]
