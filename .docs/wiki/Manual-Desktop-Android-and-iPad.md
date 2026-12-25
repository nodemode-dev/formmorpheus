# Manual: desktop, Android, iPad, touch and pens

FormMorpheus is one window on every platform. This page says what differs. The developer side is on [[Desktop]] and [[Android]].

## macOS, Windows and Linux

| | macOS | Windows | Linux |
|---|---|---|---|
| Menus | In the menu bar at the top of the screen | In FormMorpheus's own title bar | In FormMorpheus's own title bar, or View, Use the Desktop's Titlebar |
| Install | `.dmg` | `.msi` or setup `.exe` | `.deb`, AppImage or `.rpm` |
| Data folder | `~/Library/Application Support/formmorpheus` | `%APPDATA%\formmorpheus` | `~/.local/share/formmorpheus` |

- Double-click a `.fmo` to open it, also in an app that is already running. Saved and opened movies go into the system's recent documents.
- The desktop app starts its own engine; if the engine cannot start, a message says why with the path of its log.
- The AppImage can add itself to the applications menu (Preferences, General).
- Only the desktop has Video Tools (ffmpeg), Comfy, Providers, Agents, the terminal panel and the built-in voice.

## Android

FormMorpheus for Android runs on Android 14 or later, arm64. The APK is built by formcompiler as an experimental extra and is not tested on a device by this repository's checks.

- **Layout.** On a window at least 1024 dp wide with a mouse or touchpad, the desktop layout. On tablets (600 dp and wider) and phones, touch-sized targets, and the menu row scrolls sideways when it is wider than the screen.
- **Opening files.** A movie (`.fmo`), picture, video or sound opens from another app through **Open with** or **Share**. Files come in only as content addresses, up to 1 GB. In Android's file picker `.fmo`, `.psd`, `.abr`, `.brush` and font files can be chosen too (v1.2.0).
- **Where your files are.** Movies, characters, scenes, brushes and preferences are in the app's own folder. Android keeps it private, as it does for every app, so a file manager cannot show it. That is normal, not a missing permission.
- **Saving and exporting.** Files leave through Android's save sheet: you pick the folder and the name in Downloads, Documents, an SD card or a cloud drive. No permission is asked for or needed. FormMorpheus says a file is saved only once it is there, and says so when it could not be written (v1.2.0). **Save to Files...** on Home takes several movies out.
- **Uninstalling** deletes the app's folder with your movies. Keep a copy elsewhere with File, **Share Movie File**.
- **Preferences, theme and language** stay when the app is closed and opened again (v1.2.0).
- **The keyboard.** The field you type in stays above it (v1.2.0).
- **The terminal panel** has the Assistant, **Termux Agents** and **Ollama**. To start agents in Termux, allow FormMorpheus to run commands in Termux (Android settings, Apps, FormMorpheus, Permissions) and follow the two steps the panel shows.
- **Not on Android:** terminals and agent programs inside the app, FFmpeg exports (ProRes, ProRes 4444, HEVC, MP3 and the sound and picture conversions; make them on a computer), the built-in voice (a voice app on the same device, in Termux for example, and online voices work), subtitles made from a sound (type them, take them from AI voices, or import a .srt or .vtt file), video proxies, the Save to folder chooser in Export, and Pen Link. Since v1.2.0 these are not offered there, and where one was, a line says what to do instead.

## iPad

The iPad app is built by you on a Mac with Xcode (`docs/ios/BUILD.md`); there is no App Store version. It offers Dream and Board, Apple Pencil pressure, squeeze, barrel roll and hover, Files, and AI Voice (online, or a speech server on a computer on the same network). Subtitles from a sound use the iPad's own speech recognition. Not on the iPad: the built-in voice, Save to a chosen folder in Export, outside agents, the terminal panel, Pen Link, Video Tools and Comfy.

**Where your files are.** In the **Files** app, On My iPad, FormMorpheus: movies in Library, with Characters, Scenes, Brushes, Fonts and Exports beside it. With iCloud Drive chosen on Home, the movies are in iCloud Drive, FormMorpheus. The iPad asks where each save or export goes; take as long as you like (v1.2.0).

## Touch

- **Since v1.2.0** a finger takes the nearest key, handle or edge within reach, on the Stage, the Timeline, the frame grid, the Graph and in Draw and Paint. A mouse and a pen are as exact as before.

- Two-finger tap undoes and three-finger tap redoes (Preferences, Timeline, Gestures).
- Touch and hold opens the context menu; a second finger held while dragging works as Shift or Alt.
- Two fingers pan, zoom and turn the canvas in Draw and Paint.
- **Since v0.88.0** the panels can be worked without a mouse: drag bars stand in for the hidden scrollbars on the Timeline, the frame grid, Layers and the right column; the right column and the Build panel widen from their edge; Objects rows drag by pointer events, so a finger or pen moves layers, groups, strokes, fills and paths. These were not tested on a touch or pen device before release.

## Pens

- Any tablet whose driver passes pressure works in Draw and Paint: pressure, tilt, twist, the eraser end and the barrel buttons. Preferences, **Pen and Tablet** has a test pad.
- Pen hover can scrub the Timeline, a twisting pen can turn a block while performing, and a pen button can play and pause.
- A pen slide on the Timeline's ruler scales time (v0.88.0).
- **Pen Link** (Edit, **Pen Link...**) turns a tablet with a pen and a browser into a pressure drawing tablet over your local network: open the address it shows on the tablet and type the six-digit code.

Related: [[User-Manual]] · [[Android]] · [[Desktop]]
