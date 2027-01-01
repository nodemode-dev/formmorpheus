# android · HASHOUT log

Current build version: v1.17.0

## 1.2.0 · Saving, kept settings and coming back

- `saver` answers `/refused` when the copy fails (no output stream, or it breaks half way) and removes the unfinished
  document. The sheet can also name a file that was there before: one that never opened is removed only when empty.
- The outbox is emptied file by file as each sheet ends. Shared files are read later by the other app, so they go when
  they are a day old, just before Python starts (`Files.clearOutbox`).
- The token and path of an open sheet are in `onSaveInstanceState`. A result that comes to a new activity finishes the
  copy and says so in a toast, since the page that asked is gone.
- `Engine.windowScript` and `open(address, kept)`: a fresh script of kept settings for every new WebView.
- `onStart` and `onStop` resume and pause the WebView, `onResume` sends `form-resume`. `pauseTimers` is not used: it
  would stop the window's own saves. `onPause` does nothing, since a split screen still shows the window.
- The file picker offers every file when the window asks for an ending. It used to keep only the types, so Import
  greyed out `.fmo`, `.psd` and fonts, and Import brushes greyed out `.abr` and `.brush`.
- A download listener says when a file was not saved: a net for a forgotten `<a download>`, not a way out.
- When the page's process ends, the window starts again as before. At the third time within five minutes
  (`FormmorpheusApp.pageEnded`) it says so instead: a WebView that always fails left a black screen starting over for
  ever, as an emulated tablet with WebView 113 showed. Android's own HTML Viewer failed the same way there. Leaving
  the app and coming back tries once more (`onRestart`).
- No permission added.

## 0.81.0 · The Android shell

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
