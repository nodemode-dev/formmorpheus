# FormMorpheus for Android

The same window and the same engine as the desktop app, on Android 14 (API 34) and newer, arm64. Chaquopy runs the
engine's Python inside the app on a port of 127.0.0.1 it keeps between starts; an Android WebView shows the window from it.

## Build

```shell
setup/build_android [VERSION]      # release-dist/formmorpheus-VERSION-android-arm64.apk
```

It needs Java 17, the Android SDK (`ANDROID_SDK_ROOT`), Node 22, Python 3.13 as `python3.13`, and Rust with the
`aarch64-linux-android` target (pydantic-core is built for Android by `setup/android_wheels.py`). NDK 28.2.13676358 is
installed unless `NDK_HOME` names one. AGP 8.13.2, Kotlin 2.2.21, Chaquopy 17.2.0, Gradle 8.14.3.

Signing: the family's release key when `FORMAI_ANDROID_KEYSTORE`, `FORMAI_ANDROID_KEYSTORE_PASSWORD`,
`FORMAI_ANDROID_KEY_ALIAS` and `FORMAI_ANDROID_KEY_PASSWORD` are set; Android's debug key otherwise.

## What is in the shell

- `MainActivity.kt`: the WebView, the form factor (`window.__FORM_PLATFORM__`: desktop on a window at least 1024 dp
  wide with a mouse or touchpad, tablet from 600 dp, phone below), files in and out, and the bridge the window calls
  (`FormmorpheusAndroid`: save, share, and the Termux steps).
- `Engine.kt`: starts `backend/formmorpheus_android.py`, publishes its address for other Form apps and clears it when
  the engine stops, fails to start or ends. `windowScript` asks the engine for the settings the window kept; each new
  WebView gets a fresh one before its page starts.
- `SecretKey.kt`: the family's data key, wrapped by an Android Keystore key. A key that will not unwrap stops the
  engine's start with its own sentence; nothing is replaced.
- `Termux.kt` and `EngineProvider.kt`: the family's shared files, unchanged but for the package line.
- `Files.kt`: files from other apps come in only as `content:` addresses, up to 1 GB, into `Formmorpheus/Inbox`.
  Exports go out from `Formmorpheus/Outbox` through Android's save sheet or Send. A file leaves the outbox once its
  save sheet has ended, however it ended; a shared one stays readable and goes at the first start a day later.

What `save` answers the window: the name the file got, nothing when the person cancelled, `/refused` when the place did
not take the file. If Android ended the window behind the sheet, the copy is still finished and a toast names the file.

## Files and permissions

The app asks for no file permission, and `MANAGE_EXTERNAL_STORAGE` (All files access) stays out of the manifest. It is
not needed: Android's save sheet reaches Downloads, Documents, SD cards and cloud drives, and the person's choice there
is the permission. Google Play allows All files access only for apps such as file managers and backup, so expect it to
refuse an app like this one. The app's own folder under `/data` is private, as it is for every Android app: a file
manager cannot show it, so everything meant for the person leaves through the save sheet or Send.

## What is not on Android

Terminals and the agent programs (Termux runs Claude Code, Codex, OpenCode and Grok Build instead), FFmpeg (exports
that need it are made on a computer), subtitles made from a sound, and the built-in voice (a voice app on the same device
and online voices work).
