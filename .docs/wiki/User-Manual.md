# User Manual

This is the manual for the person who makes movies in FormMorpheus. It follows the full manual in the repository, `docs/MANUAL.md`, which is also the Help window in the app (Help, FormMorpheus Manual, or F1), and it brings that manual up to v0.88.0: the Objects panel's grouping, drag and fold, the base layer's Eye and Lock, and the panels you can work with a pen or a finger are described here and are not yet in `docs/MANUAL.md`.

On macOS read Cmd where these pages say Ctrl.

## The pages

| Page | What it covers |
|---|---|
| [[Manual-Screen-and-Panels]] | The window, Home (Theater), the Dream, Frames and Board interfaces, the Layers panel, the frame grid, Properties, Objects and the Library, the Build panel, folds, edges and drag bars |
| [[Manual-Animating]] | Compose, Keyframe and Perform, the Timeline's tabs, keys and easing, frame by frame, transitions, scenes on the Timeline, the camera and depth |
| [[Manual-Drawing]] | Vector drawings and their tools, editable paths and point animation, Draw and Paint, Flipbooks and onion skins, symbols |
| [[Manual-Characters-and-Scenes]] | The Character Builder, starter characters, parts, views, actions and walks, lip-sync, starter scenes, My scenes, props and scene effects |
| [[Manual-Sound-Voice-and-Text]] | Sound, recording, AI Voice, subtitles, text, and Generate with Comfy |
| [[Manual-Files-and-Export]] | Movies and `.fmo` files, opening and importing, saving, Export, the HTML page, round trips, the data folder and crash recovery |
| [[Manual-Menus-and-Shortcuts]] | Every menu as the app shows it, and the keyboard shortcuts |
| [[Manual-Preferences]] | Every page of Preferences |
| [[Manual-Assistant-and-Agents]] | The Assistant, language model providers, outside agents over MCP and the terminal panel |
| [[Manual-Desktop-Android-and-iPad]] | What differs on macOS, Windows, Linux, Android and the iPad, touch and pen use, pen tablets and Pen Link |

## Your first movie, step by step

1. Start FormMorpheus. Theater, the Home screen, opens first.
2. Choose **New Movie...** (Ctrl+N), pick a size and a frame rate, and create it. Or choose **New Flipbook...**, or File, **New from Starter Scene...** for a ready-made backdrop with props.
3. Add something with the round **Create** button at the right of the Timeline: Drawing, Flipbook, Text, Layer or Import. You can also drop pictures, video or sound on the window.
4. Press Space to play and Space again to pause. **Preview** in the Timeline's top row plays the movie full screen from the first frame; Escape leaves.
5. Save with Ctrl+S. The first save asks for a name.
6. Export with Ctrl+E: pick a Quick share tile such as MP4 video or Animated GIF.

## Common tasks

**Animate something moving across the frame.** Pick the block, switch to Keyframe (Ctrl+3), drag it on the Stage at the first frame, move the Playhead, and drag it again. Each drag writes a key. See [[Manual-Animating]].

**Draw frame by frame.** In Frames (Ctrl+Alt+2) press **New Frame-by-Frame Layer** in the Layers panel, draw, then **New Frame** (Alt+F7) for the next drawing. Onion skin shows the drawings around this one. See [[Manual-Drawing]].

**Make a character talk.** Add a starter character from the Build panel's Characters tab, put a voice on the Timeline (Record sound..., Import, or AI Voice...), then choose **Lip-sync from Sound...** on the sound block's menu. See [[Manual-Characters-and-Scenes]].

**Group the parts of a vector drawing.** Open the drawing, press **+ Layer** in the Objects panel, pick strokes, fills, paths or layers (Ctrl or Shift adds) and drag them onto the new layer, or right-click a layer row and choose **Group Object Layers**. See [[Manual-Screen-and-Panels]].

**Get a movie out to someone.** Ctrl+E for a video or GIF, File, **HTML Page...** for a web page, or File, **Share Movie File** for an editable `.fmo`. See [[Manual-Files-and-Export]].

**Let an agent work on your movies.** Preferences, **Agents**, then connect your client to the address shown. See [[Manual-Assistant-and-Agents]].

## Where this manual is out of step

- `docs/MANUAL.md` (and so the in-app Help) still describes the Objects panel of v0.87.0: Group Picked as taking only object layers, and no Eye or Lock on the base layer. The v0.88.0 behaviour on [[Manual-Screen-and-Panels]] is what the code does.
- The shortcut table in `docs/MANUAL.md` calls Shift+Ctrl+S "Save As". The File menu labels that command **Duplicate as...**.
