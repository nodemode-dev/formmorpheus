# android · HASHOUT log

Current build version: v0.78.0

## 0.78.0 · The Android shell

- FormPDF's shell with FormMorpheus's names: Kotlin, Chaquopy 17.2.0 with Python 3.13, the app's own window in a
  WebView. minSdk 34 (Android 14 is the floor the owner set), targetSdk and compileSdk 35, arm64-v8a only.
- No program is shipped in `jniLibs`: FormMorpheus's engine starts none on Android. FFmpeg export and the built-in
  voice answer that they are not available there, so `packaging.jniLibs.useLegacyPackaging` stays false.
- The data key comes from `SecretKey.kt` (the family's shared copy) and goes to Python as bytes in the start call;
  Kotlin zeroes its own copy right after. It is never passed as hex, in the environment or to a child process. `SecretKeyError` stops
  the start and its sentence is shown as it is.
- `Engine.kt` clears the engine provider on a failed start, on stop and when the engine's thread ends; a watch
  thread notices the end and lets the next window start a fresh engine.
- Files from other apps are taken only from `content:` addresses, copied with a 1 GB cap; `file:` is refused.
  A movie (`.fmo`) opens, pictures, video and sound are imported into the open movie.
- No custom permission and no `readPermission` on the engine provider (CHANGES.md): the provider itself answers only
  callers signed with the same key.
