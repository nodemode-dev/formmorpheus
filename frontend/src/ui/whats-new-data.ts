/** What's New: the additions of the recent releases in plain words, newest first. Each row's `command` is a command id
 *  that Show Me runs; add a release at the top when one ships. */
export interface Addition { title: string; text: string; command: string }
export interface Release { version: string; name: string; additions: Addition[] }

export const RELEASES: readonly Release[] = [
  {
    version: '0.86.0', name: 'Skew in drawings',
    additions: [
      { title: 'Skew picked lines', text: 'In a Vector drawing, hold Ctrl (Cmd on a Mac) and drag an edge handle of the Select Strokes box to slant the picked lines, a group or an object layer. A corner still scales each way on its own.', command: 'interface-frames' },
    ],
  },
  {
    version: '0.85.0', name: 'A fuller Board',
    additions: [
      { title: 'Draw panels large', text: 'Double-click a panel on the Board to draw on it in a large drawing layout, with a pen, an eraser and camera directions. Back to Board or Escape returns.', command: 'interface-board' },
      { title: 'Pictures and sounds on panels', text: 'Import pictures as new panels or under a sketch, attach a sound to a panel or one under the whole board, and play it all as an animatic with dissolves and wipes.', command: 'interface-board' },
      { title: 'Board timeline and scene links', text: 'Drag panels on the board timeline to reorder them and drag an edge to change a length. Make Scenes links each panel to its scene, and Use as Reference shows a panel under the Stage while you draw.', command: 'interface-board' },
    ],
  },
  {
    version: '0.84.0', name: 'Effects in Properties',
    additions: [
      { title: 'Add Effect everywhere', text: 'Right-click a block in the Sequencer, or a layer or channel in Channels, and Add Effect lists every effect, as in Schematic.', command: 'interface-frames' },
      { title: 'Effect settings in Properties', text: 'Pick an effect\'s key in Channels or the Sequencer and Properties shows its settings. Each value has a key button, filled where it has a key at the Playhead.', command: 'interface-frames' },
      { title: 'Drag to change a value', text: 'Drag a number\'s label in Properties left or right to change it; Shift takes bigger steps. Properties is read-only in Schematic.', command: 'interface-frames' },
    ],
  },
  {
    version: '0.83.0', name: 'Object layers',
    additions: [
      { title: 'Object layers and groups', text: 'The Objects panel lists every stroke, fill and path of a picked Vector drawing, on object layers and groups you add. Click one to select it on the Stage.', command: 'interface-frames' },
      { title: 'Clipping masks for objects', text: 'Turn on Clipping Mask for an object layer or group and it shows only where the one below it draws. Nothing is cut: turn it off and all of it is back.', command: 'interface-frames' },
      { title: 'Select Strokes in one click', text: 'Select Strokes is on the left toolbar in Frames, and Clipping Mask is in the Layers panel\'s right-click menu.', command: 'interface-frames' },
    ],
  },
  {
    version: '0.82.0', name: 'Lines that join',
    additions: [
      { title: 'Snap joins your lines', text: 'With Snap on, a brush line that starts or ends near another line or point joins it, and one that comes back to its start closes. Low, Medium and High set how close is close enough.', command: 'vector-edit' },
    ],
  },
  {
    version: '0.81.0', name: 'Android, providers and the Assistant',
    additions: [
      { title: 'FormMorpheus on Android', text: 'The same window and engine as on a computer, on Android 14 and newer. Open files from other apps and send exports through Android\'s sheets.', command: 'about' },
      { title: 'The Assistant', text: 'Ask in words and it runs FormMorpheus\'s own commands in the open window, each one undoable. Turn it on in Preferences, Providers.', command: 'assistant' },
      { title: 'Choose your language model', text: 'Preferences, Providers picks the provider, model and key for the Assistant, from OpenCode and Anthropic to Ollama or your own.', command: 'settings' },
      { title: 'Own titlebar and a Window menu', text: 'On Windows and Linux FormMorpheus draws its own titlebar, and a new Window menu holds the panels and the terminal panel.', command: 'settings' },
    ],
  },
  {
    version: '0.80.0', name: 'Squash, stretch, skew and key timing',
    additions: [
      { title: 'Squash and stretch anything', text: 'Drag a corner to scale each way on its own; hold Shift to keep the proportions. A side node stretches one way, groups and drawings too, and Shift scales the whole from that side.', command: 'interface-frames' },
      { title: 'Skew', text: 'Hold Ctrl (Cmd on a Mac) and drag a side node to slant what is picked. Skew X and Skew Y are in Properties and key like the other Move channels.', command: 'interface-frames' },
      { title: 'Pick a run of keys', text: 'In Channels and the Sequencer, Shift-click picks every key from the last one you clicked to this one, across the rows between. Ctrl-click (Cmd on a Mac) adds or drops one key.', command: 'timeline-tab-channels' },
      { title: 'Stretch keys in time', text: 'Alt-drag the first or last picked key to spread or squeeze the pick about the other end. Keys stay on whole frames, never meet, and one Undo puts them back.', command: 'timeline-tab-channels' },
      { title: 'Boxes that fit', text: 'A vector drawing\'s box hugs what it draws, so what lies behind it can be clicked, and a part picked inside an animated group keeps its box on the part.', command: 'interface-frames' },
      { title: 'Agents can retime and transform', text: 'With your approval, outside agents can move, scale, skew or turn one content and stretch its keys in time.', command: 'settings' },
    ],
  },
  {
    version: '0.58.0', name: 'Layers, channels and vector paths',
    additions: [
      { title: 'The Layers panel', text: 'Frames has a Layers panel beside the Stage: pick the active layer, re-order layers or drag them into a group, give them a color, pin them to the Timeline, and drop anything from the Library on a layer or between two.', command: 'frames-new-layer' },
      { title: 'A Timeline of channels', text: 'Channels shows the keys of the active layer and the pinned ones; Sequencer shows every block, sound and marker; Graph shows the curves. Hide a kind of channel from its right-click menu.', command: 'timeline-tab-channels' },
      { title: 'Frame by frame in the Timeline', text: 'A Frame-by-Frame layer starts a drawing open for drawing; New, Duplicate and Delete Frame and the frame interval sit in the Timeline bar while you draw.', command: 'frames-new-fbf-layer' },
      { title: 'Dream is the Studio', text: 'Dream lays out the same layers and Timeline for building and staging: the Build panel, the Stage, the Layers panel with Properties and the Library, and the Sequencer.', command: 'interface-dream' },
      { title: 'Editable vector paths', text: 'Vector drawings hold paths with points and handles: Pen, Curvature, Direct Selection, Pencil, Smooth, Join, Scissors, Knife and Path Eraser, To Path, and Add, Subtract, Intersect and Exclude on paths.', command: 'add-vector' },
      { title: 'Point animation', text: 'With Animate Points on, a change to a path at another frame makes point keys; the points travel from key to key, and each animated path gets a Points row in the Timeline.', command: 'add-vector' },
    ],
  },
  {
    version: '0.39.0', name: 'Generate with Comfy',
    additions: [
      { title: 'Make video with a Comfy server', text: 'Create, Generate with Comfy sends pictures from the Timeline to your Comfy server and brings the result back on new tracks, in one undo step. Desktop only.', command: 'comfy-generate' },
      { title: 'Seven ways to generate', text: 'A fluid shot from Flipbook keyframes, animate a drawing, or erase, add or relight something in a video from a drawing painted over its first frame. Matte and Upscale work on a video block.', command: 'comfy-generate' },
      { title: 'Agents can generate too', text: 'Outside agents can check the server and follow its jobs, and ask your approval to generate from the blocks you have selected.', command: 'comfy-generate' },
    ],
  },
  {
    version: '0.38.0', name: 'More on the iPad',
    additions: [
      { title: 'AI Voice on iPad', text: 'Speak with your own online key, or through a speech server on a computer on the same network. The built-in voice needs a computer.', command: 'ai-voice' },
      { title: 'Subtitles from a sound on iPad', text: 'Select a recording or a sound file and listen for its lines with the iPad\'s own speech recognition. Nothing is downloaded or sent anywhere.', command: 'subtitles' },
      { title: 'My scenes on iPad', text: 'Save as Scene keeps scenery of your own in the Scenes folder in Files, to lay behind any movie. A deleted one waits in Recently Deleted.', command: 'scene.save-as' },
      { title: 'Easier to touch', text: 'The Build panel, the scene strip and the AI Voice and Subtitles cards have larger touch targets, and Walk To Here is a touch and hold on the Stage.', command: 'character.walk-here' },
    ],
  },
  {
    version: '0.37.0', name: 'Props, effects and scenes',
    additions: [
      { title: 'Props and scene effects', text: 'The Build panel has two new tabs. Props holds 49 objects to add at the Playhead, and Effects lays rain, snow, fog, light and more over the whole movie.', command: 'props.library' },
      { title: 'Turn a character', text: 'A character made in the Character Builder can face front, three-quarters, side or back, and be flipped. Its keyframes and actions stay.', command: 'character.view-side' },
      { title: 'Scenes in your movie', text: 'A strip above the Timeline cuts the movie into named scenes. Save as Scene keeps scenery of your own to lay behind any movie, and there are five more starter scenes.', command: 'scene-new' },
      { title: 'Camera moves and depth', text: 'One click writes a push in, a pan, a whip pan or a shake from the Playhead. Depth lets the camera move far things less than near ones.', command: 'camera-move-push-in' },
      { title: 'Walk to a spot', text: 'Right-click the Stage and choose Walk To Here, or walk a character in from the left or right, or off. It plays once and is one undo step.', command: 'character.walk-here' },
    ],
  },
  {
    version: '0.36.0', name: 'Build panel',
    additions: [
      { title: 'A Build panel beside the Stage', text: 'Characters, actions, starter scenes, Create and Camera sit in a panel beside the Stage. A click adds a character at the Playhead, applies an action or adds a scene. Open it from View, Build Panel.', command: 'build-panel' },
      { title: 'Modes and Preview', text: 'Compose, Perform and Keyframe are a compact switch in the Timeline\'s top row, and the Preview button plays the movie from the first frame, full screen.', command: 'stage-fullscreen' },
      { title: 'Choose where exports go', text: 'A Save to row in Export sends files to the download folder, to a folder you choose, or asks every time. Every export is still kept in the Exports folder too.', command: 'export' },
    ],
  },
  {
    version: '0.34.0', name: 'First-session fixes',
    additions: [
      { title: 'Starter scenes in your movie', text: 'Add a starter scene\'s backdrop and props behind everything in the movie that is open, from Content, Add, Add Starter Scene to This Movie.', command: 'add-starter-scene' },
      { title: 'Actions you can see and stretch', text: 'An action plays once when you apply it, and you can drag either edge of its strip on the Timeline to make it longer or shorter. Right-click a character for Apply Action.', command: 'action-apply' },
      { title: 'Saved characters in the builder', text: 'The Character Builder lists the characters you saved under Mine, and Add to Movie closes the builder.', command: 'character.builder' },
    ],
  },
  {
    version: '0.33.0', name: 'Subtitles',
    additions: [
      { title: 'Words on the picture', text: 'Tick Show subtitles in the video and the lines are drawn on the Stage and in every export, in the font, size, position and color you choose.', command: 'subtitles' },
      { title: 'From a voice or a sound', text: 'AI voices add their subtitles when they speak. For a recording or a sound file, select its block and press Subtitles from this sound; listening runs on this computer.', command: 'subtitles' },
      { title: 'Edit and share lines', text: 'Change the text and times, add a line at the Playhead, and import or export .srt and .vtt files.', command: 'subtitles' },
    ],
  },
  {
    version: '0.32.0', name: 'AI Voice',
    additions: [
      { title: 'Type it, hear it', text: 'Type what to say, choose a voice and press Speak. The sound lands on the Timeline like any sound, ready for fades, lip-sync and export.', command: 'ai-voice' },
      { title: 'A voice on this computer', text: 'The built-in voice runs offline after a one-time setup, and a voice app on this computer can speak too, which is how a cloned voice is used.', command: 'ai-voice' },
      { title: 'An online voice', text: 'Use your own key for an online voice. Your text is sent only when you press Speak on the Online tab.', command: 'ai-voice' },
    ],
  },
  {
    version: '0.23.1', name: 'Every language, complete',
    additions: [
      { title: 'In your language', text: 'Every menu, notice and panel is translated into all 30 languages. Preferences, Interface sets the language.', command: 'settings' },
    ],
  },
  {
    version: '0.23.0', name: 'Video Tools, and names of our own',
    additions: [
      { title: 'Video Tools', text: 'Preferences shows where ffmpeg is and what it can make, and can download the family build for ProRes and HEVC.', command: 'settings' },
      { title: 'New names', text: 'Brush sets and frame rates have FormMorpheus\'s own names. Your brushes and movies are kept as they were.', command: 'new' },
      { title: 'On iPad', text: 'ProRes and transparent video come in, the library can live in iCloud Drive, and the app runs from iPadOS 16.4.', command: 'about' },
    ],
  },
  {
    version: '0.22.0', name: 'Agents, with your yes',
    additions: [
      { title: 'A terminal panel', text: 'A shell, Claude Code, Codex, Cursor and Antigravity run beside the Stage and the Timeline. View, Terminal opens it.', command: 'view-terminal' },
      { title: 'Agents ask first', text: 'An AI program on this computer can list, create and rename your movies, and export or import, after you say yes in this window.', command: 'settings' },
      { title: 'Connect a client', text: 'Preferences, Agents shows the address and the command that connect an MCP client to FormMorpheus.', command: 'settings' },
    ],
  },
  {
    version: '0.21.0', name: 'The family look, in violet',
    additions: [
      { title: 'A violet accent', text: 'FormMorpheus has its own accent color. An accent you picked yourself is kept.', command: 'settings' },
      { title: 'A new Home', text: 'A side column lists your movies, exports and Recently Deleted with their counts, and Preferences sits at its foot.', command: 'home' },
      { title: 'AMOLED Black', text: 'A pure black theme joins the others, 29 in all.', command: 'settings' },
    ],
  },
  {
    version: '0.20.0', name: 'Your library is the window\'s alone',
    additions: [
      { title: 'A key for the window', text: 'The engine answers only its own window, so no other program on the computer can ask it for your movies.', command: 'about' },
      { title: 'This computer only', text: 'The engine listens on this computer and nowhere else, always.', command: 'about' },
    ],
  },
  {
    version: '0.19.0', name: 'A start that says what went wrong, and a clean close',
    additions: [
      { title: 'A start you can trust', text: 'If the app cannot start, a message says why and where the engine keeps its log.', command: 'about' },
      { title: 'Nothing left behind', text: 'Closing the app also closes its engine on every system, and a leftover from a crash is replaced at the next start.', command: 'about' },
      { title: 'Settings that stay', text: 'Your theme, language and preferences are kept from one launch to the next.', command: 'settings' },
    ],
  },
  {
    version: '0.18.4', name: 'Help that always opens, and ffmpeg found on a Mac',
    additions: [
      { title: 'Help', text: 'Every button in the Help Center opens something: the Manual and Send an idea inside the app, and the FormMorpheus page in your browser.', command: 'help-center' },
      { title: 'ffmpeg on a Mac', text: 'Opened from Finder or the Dock, the app finds an ffmpeg installed with Homebrew or MacPorts, so ProRes, HEVC and MP3 export are offered.', command: 'export' },
    ],
  },
  {
    version: '0.18.0', name: 'A new icon, and FormMorpheus on iPad',
    additions: [
      { title: 'A new icon', text: 'FormMorpheus has a new app icon everywhere it appears.', command: 'about' },
      { title: 'On iPad', text: 'The iPad app keeps movies in Files, works with the menu bar and Apple Pencil Pro, and exports with the iPad\'s own encoders.', command: 'help' },
    ],
  },
  {
    version: '0.17.2', name: 'Open items closed',
    additions: [
      { title: 'Brushes', text: 'Bristle and knife streaks follow the stroke in every direction, and paints have no repeating pattern.', command: 'new-flipbook' },
      { title: 'Numbered pictures', text: 'Import numbered pictures or a folder of them as one Flipbook at the frame rate you choose.', command: 'home' },
      { title: 'Pens and tablets', text: 'Strokes survive system interruptions, and tablets that report pressure as a mouse can use it.', command: 'home' },
    ],
  },
  {
    version: '0.17.1', name: 'Brushes and editing, finished off',
    additions: [
      { title: 'Brushes', text: 'Chrome reads as metal, Rough hatch hatches, chalks and charcoals shade wide when tilted, and bristle strokes fray at the end.', command: 'new-flipbook' },
      { title: 'Copy between movies', text: 'Copy blocks in one movie and paste them into another with their pictures and sounds.', command: 'home' },
      { title: 'Help by version', text: 'The manual shows what each version added, and its search steps through every match.', command: 'help' },
    ],
  },
  {
    version: '0.17.0', name: 'Open groups, truer brushes and artwork import',
    additions: [
      { title: 'Groups you can open', text: 'Open a Group to see its own tracks, drag blocks in and out, and add content inside it.', command: 'home' },
      { title: 'Brushes that read right', text: 'Oil without seams, knives that smear, watercolor that bleeds, gouache and texture brushes with real grain, and pencils that shade with tilt.', command: 'new-flipbook' },
      { title: 'Artwork files', text: 'Open layered .procreate artwork as a Drawing with its layers, blend modes and groups.', command: 'import-file' },
      { title: 'Fonts library', text: 'Install a font once and use it in every movie; a missing font asks to be replaced or kept.', command: 'add-text' },
      { title: 'Share more ways', text: 'Share a movie from the Theater as a video, frames or the movie file, and save frames into a folder.', command: 'export' },
      { title: 'Frame rate and timing', text: 'Changing the frame rate keeps every frame by default, and durations take hours, minutes and seconds.', command: 'settings' },
      { title: 'Resize by holding', text: 'Hold the toolbar between the Stage and the Timeline and drag to resize them.', command: 'home' },
    ],
  },
  {
    version: '0.16.0', name: 'Every gap closed, deeper effects and a calmer export',
    additions: [
      { title: 'Export progress', text: 'Frames done, time elapsed and time left, with Cancel, and a chip that stays while you work.', command: 'export' },
      { title: 'More effects', text: 'Ripple, Halftone, Outline, Gradient Map, Glitch, Kaleidoscope, Hue Range Shift and more, each with its own switch.', command: 'mode-keyframe' },
      { title: 'Titles', text: 'Presets, gradient fill, glow, text on a path and animators over a range of letters, words or lines.', command: 'add-text' },
      { title: 'Camera', text: 'Shake, follow and parallax depth per track, and a count-in before a Perform take.', command: 'mode-keyframe' },
      { title: 'Watercolor and oil', text: 'Watercolor pools, darkens at its rim and bleeds while wet; oil frays at the ends and widens with tilt.', command: 'new-flipbook' },
      { title: 'Timeline', text: 'Hide one block, J K L shuttle, Space to pan, seconds and frames on the ruler, Flipbook cells on the blocks.', command: 'home' },
      { title: 'Theater', text: 'Gallery or Library layout, movie Info and Tags, and movies that reopen where you left them.', command: 'home' },
      { title: 'Sound and delivery', text: 'MP3, loudness and true peak, beat markers, sprite sheets, proxies for big videos and clear safe areas.', command: 'export' },
    ],
  },
  {
    version: '0.15.0', name: 'Pens and tablets, brush presets and a closer feel',
    additions: [
      { title: 'Pen tablets', text: 'Pressure, tilt, the eraser end and barrel buttons, with a test pad, a pressure curve and palm rejection in Preferences.', command: 'settings' },
      { title: 'Pen Link', text: 'Draw from a tablet\'s browser with its pen pressure and tilt, over your own network, paired by a code.', command: 'pen-link' },
      { title: 'Brush presets', text: 'Brush files bring their settings, folders and textures, with a preview of every brush before it lands.', command: 'new-flipbook' },
      { title: 'Real oil and watercolor', text: 'Oil streaks hair by hair and picks up the paint below; watercolor pools at its edges and bleeds while wet.', command: 'new-flipbook' },
      { title: 'Saves itself', text: 'New movies appear in the Theater at once and every change is saved as you work.', command: 'home' },
      { title: 'QuickShape', text: 'Hold at the end of a stroke to snap it to a line, arc, ellipse, rectangle or polygon.', command: 'new-flipbook' },
      { title: 'Track headers', text: 'Names, hide, lock, mute and solo beside the tracks, and drops that make a new track.', command: 'home' },
      { title: 'Perform retakes', text: 'Retake, a pre-roll and a punch range, and keys to turn and scale with a mouse.', command: 'mode-keyframe' },
    ],
  },
  {
    version: '0.14.0', name: 'Effects, titles, shapes and sound post',
    additions: [
      { title: 'Effects library', text: 'Drop shadow, glow, color correction, vignette, pixelate, blurs, motion blur, chroma and luma key, chromatic aberration and mirror, all keyable, reorderable and copyable.', command: 'mode-keyframe' },
      { title: 'Rich titles', text: 'Style single words, add a shadow or a background box, and build text on letter by letter, word by word or as a typewriter.', command: 'add-text' },
      { title: 'Shapes and solids', text: 'Draw shapes with gradient fills and animated strokes, fill the movie with a solid, and color-correct everything below with an Adjustment block.', command: 'home' },
      { title: 'Sound post', text: 'EQ, compressor, reverb, ducking, level meters with loudness, normalize, and sound-only exports.', command: 'record-audio' },
      { title: 'Delivery', text: 'Export presets, size targets, vertical reframing with a focus point, watermarks, animated WebP and APNG, and layered PSD.', command: 'export' },
      { title: 'Drawing and Flipbooks', text: 'Painting runs in the background, wet paint drags, shine, palettes, and Flipbook timing with an exposure sheet and an underlay.', command: 'new-flipbook' },
      { title: 'Stage guides', text: 'Grid, thirds, safe areas and guides you drag from the rulers.', command: 'stage-options' },
    ],
  },
  {
    version: '0.13.0', name: 'Brush Studio, real wet paint, sound recording and editing tools',
    additions: [
      { title: 'Brush Studio', text: 'Edit every part of a brush on a live drawing pad: stroke, taper, shape, grain, rendering, wet mix, color dynamics, pressure curves and more.', command: 'new-flipbook' },
      { title: 'Real wet paint', text: 'Wet brushes pick up and mix the paint already on the canvas, and blue over yellow makes green.', command: 'new-flipbook' },
      { title: 'New tips and grains', text: 'Pencils, charcoal, chalk, bristles and sponges now each have their own tip and paper grain.', command: 'new-flipbook' },
      { title: 'Record sound', text: 'Record a voice-over straight onto the Timeline, with takes, punch-in, fades, pan, mute and solo.', command: 'record-audio' },
      { title: 'Editing tools', text: 'Snapping, markers, speed, reverse and freeze, transitions between blocks, and fit or fill for imported media.', command: 'home' },
      { title: 'Help Center', text: 'Guided tutorials that run inside the app, the manual, and a place to send ideas.', command: 'settings' },
      { title: 'Keyboard and screen readers', text: 'Reach every control from the keyboard, with names for screen readers and reduced motion.', command: 'settings' },
    ],
  },
  {
    version: '0.12.0', name: 'Faster playback, smooth dragging and brush folders',
    additions: [
      { title: 'Faster playback', text: 'Movies with many sparse drawings play faster from the first pass.', command: 'play' },
      { title: 'Smooth dragging', text: 'Moving, scaling and turning a block on the Stage stays smooth on big movies.', command: 'home' },
      { title: 'Quicker video jumps', text: 'Jumping far into a long video reaches the exact frame sooner.', command: 'import-file' },
      { title: 'Brush folders', text: 'Your brush libraries are folders of brush files you can browse. Show brush folder opens them.', command: 'new-flipbook' },
      { title: 'Paste and Insert', text: 'In a Flipbook, Paste and Insert (or Alt with Paste) pushes the later frames along.', command: 'new-flipbook' },
    ],
  },
  {
    version: '0.11.0', name: 'A smoother Stage, a second color and tips',
    additions: [
      { title: 'Smooth zoom and pan', text: 'Zooming and panning the Stage stays smooth on big movies, and playback reuses frames it has already drawn.', command: 'play' },
      { title: 'Your movie by name', text: 'The movie name sits in the title bar. Click it to rename the movie.', command: 'home' },
      { title: 'Copy to Folder', text: 'Copy movies to any folder from the Theater, and see or change where your library lives.', command: 'home' },
      { title: 'Layers to tracks', text: 'A layered Drawing can turn each of its layers into its own track.', command: 'add-drawing' },
      { title: 'Secondary color', text: 'Pick a real secondary color, swap the two, and click the previous color to go back.', command: 'new-flipbook' },
      { title: 'Transform several layers', text: 'Select several layers and move, scale or warp them together.', command: 'new-flipbook' },
      { title: 'Tips', text: 'A short tip shows the first time you open each mode. Turn tips off in Preferences.', command: 'settings' },
    ],
  },
  {
    version: '0.10.0', name: 'Folders, crop on the canvas, more fonts and sturdier files',
    additions: [
      { title: 'Theater folders', text: 'Movies can be stacked into real folders, and you can hold and carry several movies at once into a folder.', command: 'home' },
      { title: 'Crop on the canvas', text: 'Crop right on the picture in Draw & Paint, with a Flipbook time bar to check the frames as you go.', command: 'new-flipbook' },
      { title: 'Export brushes, sets and libraries', text: 'Send your brushes, brush sets and whole libraries back out as files to share or keep.', command: 'new-flipbook' },
      { title: '15 font families', text: 'Fifteen built-in font families, including Arabic, Chinese, Japanese, Korean, Thai and Devanagari.', command: 'add-drawing' },
      { title: 'Video with transparency', text: 'Video that has transparency now keeps it on the Stage instead of showing black.', command: 'export' },
      { title: 'HEIC pictures', text: 'HEIC photos open through the engine when you have ffmpeg 7.1 or newer.', command: 'add-drawing' },
      { title: 'Push, extend and contract content', text: 'Move what is inside a block by a frame, stretch it longer or shorter, and flip the order of its content.', command: 'mode-keyframe' },
      { title: 'Loop range and pen play', text: 'Set a loop range to repeat a part of the movie, and press the pen button to play. A four-finger tap previews the movie.', command: 'play' },
      { title: 'Insert a file', text: 'Bring any picture, video or sound in from the Create menu with Insert a file.', command: 'import-file' },
      { title: 'Recover Lost Movies', text: 'Find movies that were left behind after a crash or a moved folder and bring them back.', command: 'recover-lost' },
      { title: 'Safer engine', text: 'The engine now checks the host and origin of every request, and old movie files load cleanly.', command: 'settings' },
    ],
  },
  {
    version: '0.9.0', name: 'Text, onboarding, export and import formats',
    additions: [
      { title: 'Text formatting', text: 'Style text on the Stage and edit it in place.', command: 'add-text' },
      { title: 'Examples, tour and What\'s New', text: 'Three example movies, a short tour, this page and an About window help you get started.', command: 'tour' },
      { title: 'More ways to export', text: 'A preview window, H.264, HEVC, ProRes and VP9 video as .mp4, .mov or .webm, GIF presets and picture frames in PNG, JPG, TIFF, TGA, BMP and WebP.', command: 'export' },
      { title: 'More ways to import', text: 'Open TGA pictures and layered PSD, ORA, KRA and PDN files as Drawings; ProRes video and AIFF, CAF and AC-3 sound are converted by the engine.', command: 'add-drawing' },
      { title: 'A canvas for each Drawing', text: 'Every Drawing or Flipbook can have a canvas size of its own.', command: 'new-flipbook' },
      { title: 'Touch and pen gestures', text: 'Multi-finger taps and pinches work on the Stage and in Draw & Paint.', command: 'help' },
      { title: 'A library folder', text: 'Choose where your movies are kept, and share a movie with or without its history.', command: 'settings' },
    ],
  },
  {
    version: '0.8.0', name: 'Motion paths, the Graph, bones and a friendlier start',
    additions: [
      { title: 'Example movies and a tour', text: 'Three small example movies wait in your Theater, and a short tour points out the Stage, the Timeline, the modes and the Create menu. Both can be brought back from Help.', command: 'tour' },
      { title: 'Preview in the Theater', text: 'Rest the pointer on a movie in the Theater to see it move. Sharing a movie asks whether to keep its full undo history or to make the file smaller.', command: 'home' },
      { title: 'Graph editor and custom eases', text: 'Draw your own easing curves with Bezier handles, with overshoot, and reverse a span with one click.', command: 'graph-editor' },
      { title: 'Motion paths, pivots and parenting', text: 'Bend the path a Move takes with handles on the Stage, turn things around a pivot you place, and make one block follow another.', command: 'mode-keyframe' },
      { title: 'Camera, bones and lip-sync', text: 'Key a movie camera, rig a drawing with bones, and have mouth shapes follow a voice track.', command: 'mode-keyframe' },
      { title: 'Stage Options', text: 'Background color, transparency, the Backstage, the timecode and Onion skins in one panel, also on the Stage right-click menu.', command: 'stage-options' },
      { title: 'Keyboard Shortcuts editor', text: 'Every command with its keys. Change them, and conflicts are moved with a message.', command: 'shortcuts' },
      { title: 'Brush library and blend modes', text: '165 original brushes in 19 sets, import of brush files, and 25 blend modes with a true pass-through.', command: 'new-flipbook' },
      { title: 'Theater management', text: 'Select several movies, rename, duplicate, stack movies into folders and use the right-click menu.', command: 'home' },
      { title: 'Round trips', text: 'Send the current frame to the form image editor and the whole movie to the form effects editor, and bring them back.', command: 'export-fvd' },
    ],
  },
  {
    version: '0.7.0', name: 'Groups, masks, Warp and a faster Stage',
    additions: [
      { title: 'Layer groups and masks', text: 'Group Drawing layers, give them opacity and blend modes, and paint masks that hide without erasing.', command: 'add-drawing' },
      { title: 'Flipbook row masks and mini preview', text: 'Rows can cut the row below them, and a small preview loops beside the strip at the movie rate.', command: 'new-flipbook' },
      { title: 'Warp and Distort keys', text: 'Bend a block with a mesh or four corners and key the bend over time.', command: 'mode-keyframe' },
      { title: 'Loop the visible region', text: 'Play only the part of the Timeline you can see, with sound restarting at its start.', command: 'play' },
      { title: 'GPU compositing', text: 'The Stage and exports draw on the graphics card when it matches the processor path. It is on by default and can be turned off in Preferences.', command: 'settings' },
    ],
  },
  {
    version: '0.6.0', name: 'More export formats, recovery and 30 languages',
    additions: [
      { title: 'ProRes and HEVC export', text: 'Export ProRes 422 HQ, ProRes 4444 with transparency and HEVC through the ffmpeg you have installed.', command: 'export' },
      { title: 'Recently Deleted', text: 'Deleted movies and exports stay for 30 days and can be restored.', command: 'home' },
      { title: 'Crash recovery', text: 'If the window closes by accident, the next start offers to bring your movie back.', command: 'recovery-points' },
      { title: 'Thirty languages', text: 'The whole interface in 30 languages, switched live in Preferences.', command: 'settings' },
      { title: 'The Manual', text: 'A searchable manual inside the app. Press F1.', command: 'help' },
    ],
  },
];
