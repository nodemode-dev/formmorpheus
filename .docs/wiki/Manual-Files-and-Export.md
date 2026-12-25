# Manual: files, saving and export

Movies, opening and importing, saving, every export, and where FormMorpheus keeps your things. The long form is "Movies and .fmo files", "Importing media", "Export", "HTML page", "Preferences, The data folder" and "Crash recovery" in `docs/MANUAL.md`.

## Movies and .fmo files

A movie is one `.fmo` file holding every track, drawing, picture and sound and the full undo history, so Undo works after you reopen it.

- **Save** (Ctrl+S) writes to the movie library; the first save asks for a name.
- **Duplicate as...** (Shift+Ctrl+S) saves a copy under a new name.
- **Open...** (Ctrl+O) shows your movies; **Open Movie File...** (Shift+Ctrl+O) opens a `.fmo` from anywhere; **Open Recent** lists the latest ten.
- **Share Movie File** and **Share Movie File with History** hand out a `.fmo` (the second keeps the undo steps).
- **Close Movie** (Ctrl+W).
- **Movie Settings...** (Ctrl+J): size up to 3840 pixels a side, frame rate presets from 12 to 120 or custom, duration, transparent background, and loop, ping pong or one shot.
- **Autosave** can write the open movie every 10 seconds to 5 minutes (Preferences, General).

## Opening and importing

Import with Ctrl+I, Content, Add (Photo..., Video..., Audio..., File...), or a drop anywhere on the window.

| Kind | Formats | What happens |
|---|---|---|
| Video | MP4, MOV, WebM and what the window can decode | Frame-accurate. On the desktop, ProRes or HEVC the window cannot decode is converted by ffmpeg, or refused with the reason when there is none. |
| Sound | WAV, MP3, AAC, FLAC, Ogg, Opus | A sound block with its waveform |
| Pictures | PNG, JPEG, WebP, AVIF, BMP, TIFF | A picture block |
| Layered art | PSD, ORA, KRA, `.procreate` | A Drawing with its layers |
| SVG | SVG | A character with a part per group; or File, SVG as Vector Drawing... |
| Tahoma2D and OpenToonz projects (v1.1.0) | the project folder, or a `.zip` of it | Each scene becomes a movie in the library: vector levels as Vector drawings, raster levels as Drawings and Flipbooks, with sub-scenes, links, motion, camera and sound. File, Import Tahoma2D or OpenToonz Project... |
| Animated GIF | GIF | A Flipbook with the GIF's holds |
| Fonts | TTF, OTF, WOFF, WOFF2 | Ready in the Text card |
| Actions | `.fmact` | Added to the selected character |
| Symbols | `.fmsym` | File, Symbols from File... |
| Movies | `.fmo` | Opens the movie |

A movie project from another animation app cannot be read; export it from that app as a video, a folder of numbered PNG frames (one Flipbook) or an animated GIF.

## Export

Export... (Ctrl+E) has **Quick share** tiles (MP4 video, Animated GIF, PNG frames, Current frame, Movie file) and an **Advanced** tab (size, range, one shot or ping pong, sound, transparent background, quality, and presets).

| Format | Notes |
|---|---|
| MP4 | H.264; AAC sound where the window can encode it, otherwise Opus with a warning |
| WebM | VP9, with transparency when asked |
| MOV | The QuickTime container |
| ProRes, ProRes 4444, HEVC | Made by the engine with ffmpeg, desktop only. Preferences, **Video Tools** shows which ffmpeg is used and can **Download ffmpeg** (the family's LGPL build). Without one, these are listed as unavailable. |
| Animated GIF | 2 to 256 colors, dither, loop, timing, alpha threshold, custom palette |
| PNG, JPG or WebP frames | One picture per frame, in a zip |
| PNG still | The current frame |
| Sprite sheet, sound only | From the Quick share tiles |

**Where exports go.** The **Save to** row under the tabs: the download folder, **Choose...** (a folder; a taken name becomes "name 2"), **Ask every time**, or **Forget folder**. In the desktop app, with no folder chosen, exports stay in the Exports folder of the data folder. Every export is also kept in the engine's Exports, listed on Home. On Android and the iPad the system asks where to save each file, and a copy stays in Exports; see [[Manual-Desktop-Android-and-iPad]].

## The HTML page

File, **HTML Page...** saves the movie as one self-contained web page, every frame inside it, up to 1280 pixels wide. It loops unless the movie plays once, with a play and pause button. Button symbols placed on the movie's own tracks light up, play, jump to a marker or open a link.

## Round trips

File, **Round Trips**: Current frame as formvis document..., Movie as formvfx composition..., Character as SVG for Vector App..., Import formvis document... and Import formvfx composition.... File also has **SVG as Vector Drawing...**, **Drawing as SVG...**, **Symbol as File...** and **Symbols from File...**.

## The data folder

The settings file, Characters, Scenes, Exports, Recently Deleted, Brushes, the voice and the Agent folder all live in one data folder named `formmorpheus`:

- Windows: `%APPDATA%\formmorpheus`
- macOS: `~/Library/Application Support/formmorpheus`
- Linux: `~/.local/share/formmorpheus`, or under `XDG_DATA_HOME`

`FORMMORPHEUS_DATA_DIR` moves it, and a portable copy (`FORMMORPHEUS_PORTABLE=1`, `--portable`, or a `portable` file beside the app) keeps it beside the app. Preferences, General shows the **Settings folder** and **Library folder**.

On Android this folder is private to the app, which is normal: files leave through the save sheet. On the iPad it is in the Files app, On My iPad, FormMorpheus. See [[Manual-Desktop-Android-and-iPad]].

## Recovery

- **Restore Last Recovery Point**, **Recovery Points...** and **Recover Lost Movies...** are in the Edit menu.
- A recovery copy of the open movie is kept while you work; after a crash the next start offers the copies of windows that stopped.
- Deleted movies, characters, scenes and exports wait in Recently Deleted on Home for 30 days.

Related: [[User-Manual]] · [[Media-and-Export]] · [[Manual-Preferences]]
