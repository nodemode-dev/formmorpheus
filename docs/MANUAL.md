# FormMorpheus Manual

FormMorpheus is an animation studio: a **Stage** on top, a **Timeline** below. You arrange blocks of content on tracks, draw frame by frame, animate with keyframes, or perform a move live and let the app record it. This manual covers the whole app in short sections. In the app, open it from Help · FormMorpheus Manual, or press F1.

On macOS use Cmd where this manual says Ctrl. The table of keys is under Keyboard shortcuts.

## Getting started

1. Start the app. The **Home** screen opens first.
2. Choose **New movie** (Ctrl+N), pick a size and a frame rate, and press create. Or choose **New flipbook** to start a frame by frame animation. Or choose File · **New from Starter Scene...** and pick a scene: a new movie opens with the scene's background and props, each on its own track, and a guide line on the floor. A starter character added from the Characters panel then stands on that floor at half its size, and in a movie of another size than 1920 by 1080 it stands on the floor at the scene's size.
3. Add content with the round **Create** button at the right of the Timeline: Drawing, Flipbook, Text, Track, or Import.
4. Press Space to play. Press Space again to pause. To see the movie as it will look when finished, press **Preview** in the Timeline's top row: it plays from the first frame, full screen, and Escape leaves.
5. Save with Ctrl+S. The first save asks for a name.

You can also drop pictures, video or sound anywhere on the window to bring them into the movie.

## The screen

![The whole window with a starter park scene on the Stage, a character selected, the Build panel on the left and the Timeline below.](img/window-overview.webp)

- **Title bar and menus**: File, Edit, Movie, Content, View, Window and Help. On macOS the menus are in the menu bar at the top of the screen. On Windows and Linux FormMorpheus draws its own title bar with the menus in it, the movie's name and the window buttons; drag its empty part to move the window, double-click it to maximise. On Linux, View · Use the Desktop's Titlebar keeps your desktop's title bar instead, with the menus in a row under it. On Android every menu stays in one row, which scrolls sideways on a narrow screen.
- **Stage**: the movie frame, with a dimmed backstage around it. Content shows here as it will export. A timecode shows the Playhead position.
- **Build panel**: a column beside the Stage with seven tabs: Characters, Actions, Scenes, Props, Effects, Create and Camera. Open it with View · Build Panel. See The Build panel below.
- **Scene strip**: a row of scene cards above the Timeline. See Scenes on the Timeline.
- **Timeline**: tracks of content blocks, with the Playhead, the play controls, a Preview button, the Movie settings button, Multi-select, Camera mode, the Compose, Perform and Keyframe switch and the Create button.
- **Split**: drag the line between Stage and Timeline to give either more room. The place is remembered.
- **Status bar**: shows the engine state, running jobs and short notices.
- **Command search**: Ctrl+K lists every command. Type a few letters and press Enter.

Drag the Timeline with the wheel: the wheel scrolls tracks, Shift+wheel or a sideways swipe moves in time, Ctrl+wheel (Cmd on a Mac) zooms in time, and Alt+wheel makes the tracks taller or shorter, keeping the track under the pointer in place. Ctrl+= and Ctrl+- zoom, Ctrl+0 fits the whole movie. In the zoom buttons at the foot of the Sequencer, the double arrows are buttons too: the sideways one fits the whole movie, the up-and-down one puts the tracks back to their usual height.

Whatever you pick comes into view in the Timeline: a block, a layer or a part inside an opened group, picked in the Layers panel, Objects, the Stage or anywhere else, scrolls the tracks up or down to its row, and along the frames when it lies outside the frames in view.

A layer, a group or a part picked from a list (the Layers panel, Objects, or a layer's name in Channels or the Sequencer) also brings the Playhead to it when the Stage would not show it: the Playhead moves to the middle of its block, so it shows on the Stage. Where the Playhead already lies inside the block, it stays. Preferences · Timeline · **When you pick from a list, the Playhead** changes this: **Moves to it when it is not on the Stage** (the default), **Always moves to its middle**, or **Stays where it is**. A part inside a group is measured from its own block, however deep the group is.

The zoom pill at the Stage's corner holds, from left to right: **Full Screen** (two arrows pointing apart), zoom out, the zoom percentage, zoom in, and **Fit Stage** (four corners), which fits the whole movie frame in the window.

The Frames bar above the frame grid stays one row at every width. When it is wider than the window it scrolls sideways: an arrow with a fade shows at the end with more to see (and at the start once scrolled), click it or use the wheel over the bar to scroll. At 1400 and 1000 pixels and below the bar's buttons show icons only, with their names in their tooltips.

On a narrow window the right column opens over the Stage only, so the Timeline and the end of its bar stay in reach. The Timeline's top row stays one row as the window narrows and keeps every control: Theater and then the Channels, Sequencer, Graph and Schematic tabs show their icons (the names are in their tooltips), the level meter shows its bars without the loudness numbers (those are in its tooltip), and the frame readout shows the frame without the timecode (the Stage still shows it).

### The Build panel

![The Build panel open on its Characters tab, scrolled to the Character view section, beside a Stage that shows a starter park scene.](img/build-panel-characters.webp)

The Build panel sits beside the Stage, not over it. The person button in the title bar, beside Layers and Properties, shows or hides it in Dream, in Frames and while the Vector Studio is open. The same button is at the foot of the tools column, and the command is View · Build Panel. Dream and Frames each remember whether it is open. It is there only while a movie is open in the editor: not on Home, in Draw and Paint, or in the full-screen preview. It remembers whether it is open and which tab you were on, and it starts closed on a window narrower than 1100 px. Its seven tabs sit in two rows. Use the arrow keys to move between them.

- **Characters**: **New Character...** opens the Character Builder. **Mine** lists the characters you saved and **Starters** lists the built cast. A click adds that character to the movie at the Playhead. At the end of the tab, a **Character view** section turns the selected character to the front, three-quarter, side or back view, or flips it (see Character views).
- **Actions**: the actions of the selected character, its own first and then the starter actions. A click applies one the way Apply Action... does, so it plays once. With no character selected the tab says "Select a character to see its actions."
- **Scenes**: **My scenes** at the top, with **Save as Scene...** above them, and then the starter scenes. A click on a scene adds its backdrop and props behind everything in the movie. **Background Color...** under the starter scenes sets the Stage's background. See Starter scenes and My scenes.
- **Props**: 49 ready-made objects to add to the movie, in three styles and eight categories, with a search box. See Props.
- **Effects**: **Movie FX**, weather, particles and light to lay over the whole movie with a list of the ones already in it, and **Layer FX**, every effect for the picked layer or block. See Scene effects and layer effects.
- **Create**: the rows of the Create card: Drawing, Vector Drawing, Flipbook, Text, Layer, shapes, pictures, video and sound to import, Record sound, AI Voice and Subtitles. A row is greyed out when its command is.
- **Camera**: **Camera mode**, which turns the camera frame on the Stage on; **Camera moves**, ready-made moves with a length of 0.5, 1, 2 or 4 seconds; **Transitions**, the group transitions Crossfade, Dip to Color, Wipe and Push, and Remove Transition; and **Depth**, which sets how much each picture track moves with the camera. See Camera.

### Workspaces

Window, **Workspace** sets how much of the window the Stage gets.

- **Canvas Only** (Tab, with nothing but the Stage in focus) gives the Stage the whole window: the Timeline, the Build panel and the right column go away, and the tools stay. The Vector Studio's drawing panels stay open or closed as you left them; their own button closes them to the thin icon column. Tab again, or Canvas Only again, brings back exactly what was there. Tab on a button still moves the keyboard focus.
- **Default** shows the Timeline, the Build panel and the right column, with the Stage and the Timeline divider where it starts.
- **Save Workspace...** keeps the layout as it is now under a name of your own: which areas show, whether the Studio's tools float, and where the divider sits. Its name then shows in the list; **Delete Workspace** takes the one in use out.

## Modes

![The top row of the Timeline: the Theater button, the Movie settings, Multi-select and Camera mode buttons, the Compose, Perform and Keyframe switch, the play controls, the Preview button and the Create button.](img/timeline-top-row.webp)

The three modes change what dragging on the Stage does. They are a compact switch in the Timeline's top row, after the Theater and Camera mode buttons; when the row is narrow only the icons show, and each keeps its name as a tooltip. Switch with Ctrl+1, Ctrl+2 and Ctrl+3, or from the View menu.

| Mode | Keys | Dragging a block on the Stage |
|---|---|---|
| Compose | Ctrl+1 | moves, scales and rotates it as a plain edit; on a block with keys, its whole motion |
| Perform | Ctrl+2 | plays the movie and records your gesture as keys |
| Keyframe | Ctrl+3 | writes keys at the Playhead for the change you make |

## Interfaces: Dream and Frames

The switch at the right of the title bar, or View > Interface, changes how the window is arranged for the open movie. Both arrange the same movie: what you make in one shows and plays in the other, and you can switch at any time (Ctrl+Alt+1, Ctrl+Alt+2 and Ctrl+Alt+3 for Board). Each movie remembers the interface it was last open in; Preferences > General > New movies sets the one new movies start in. On the iPad the window offers Dream and Board.

- **Dream** is the Studio, for building and staging the movie: the Build panel (characters, actions, scenes, props, effects, Create and the camera) at the left, the Stage, and on the right the Layers panel over Properties, Objects and the Library. The Timeline under them opens on its **Sequencer** tab, every layer's blocks with sound, markers, scenes and the camera; its **Channels** tab shows the key channels of the active layer instead. The layers button at the right of the title bar hides or shows the right column; on a narrow window or the iPad the column opens over the Stage from that button.
- **Frames** is for animating and frame-by-frame work. A tools column runs down the left of the Stage (Selection, the shape tools, Pen, Brush and Text, and Build at its foot), the Layers panel, Properties and the Library sit in a column on the right, and the Timeline opens on its **Channels** tab.

Both use the same Layers panel and the same Timeline; each remembers its own Timeline tab.

### The studios: Stage, Vector and Raster

The switch beside it, or View > Studio, changes what you do to the picture. The Timeline, the Layers panel and Properties stay where they are, so you can key anything without leaving what you are drawing.

| Studio | Key | What you do there |
| --- | --- | --- |
| Stage | Alt+Shift+1 | place, move and animate blocks |
| Vector | Alt+Shift+2 | draw and edit the picked Vector drawing: paths, points, shapes, brushes. With no block picked it opens the one on the active layer at the Playhead. When what is picked is not a Vector drawing, a message says so and nothing changes; add one with **Vector Drawing** under Add new. In an empty movie it starts the first one |
| Raster | Alt+Shift+3 | paint on the picked Drawing or Flipbook. Any other block with a picture is rasterized first, after asking |

- There is nothing to finish first. Pick another Vector drawing in the Layers panel, on the Timeline or with a double-click on the Stage, and the Vector Studio goes on to it; pick a Drawing or Flipbook while painting, and the Raster Studio does the same. Picking any other block takes you to the Stage. What you drew or painted is kept.
- **Layer FX in the studios.** The Build panel's Effects tab works in all three. A Vector drawing with effects, an opacity, a blend mode or a mask shows them while it is open; its plain picture shows while you draw. The **Effects** button beside Done turns that off and on. With Warp, Distort or Bones it starts off, because the points would not lie on the bent picture, and with several drawings and the onion skin on it starts off too.
- **Rasterize...** on the Content menu and a block's right-click menu turns a Vector drawing, text, shape, picture or group into a Drawing, or into a Flipbook when it changes over its length. **Preserve Layer FX** keeps its effects live on the new block, with their keys; without it they are drawn into the pixels. Its place, size, turn and opacity stay on the block with their keys either way. A block longer than 120 frames is sampled every second frame or less often, and never becomes more than 240 drawings. Undo brings the shapes back.

A window narrower than 1240 pixels has no studio switch; the View menu and the keys still work.

### The Layers panel

The Layers panel heads the right column, over Properties, Objects and the Library. It lists the movie's layers top to bottom; the top layer draws over the ones under it. A new movie starts with one layer, Layer 1, so there is always somewhere to draw and to drop.

- Each row starts with its **Timeline box**: tick it and the layer's channels stay in the Timeline whichever layer is active, so several layers show there together (a dot in the box means the layer shows because it is the active one). Ctrl-click (Cmd-click on a Mac) a layer's name to add it to the Timeline for now, or take it out, without changing the active layer, and Shift-click to add every layer from the active one to that one; a plain click clears those picks. Picked layers are tinted and their box shows a dot; a tick stays until you clear it. After the box comes what the layer holds (a vector drawing, frame-by-frame drawings, a picture, video, sound, text, a shape, a group, a character, a symbol, or a mix of clips), its name and its color, then the **eye** that shows or hides it and the **lock** that stops it being changed. The lock shows on the active row and when you point at a row; a locked layer always shows it.
- Click a layer to make it the active one; its block at the Playhead (or its first block) is picked with it, so the Stage, the Timeline and Properties agree. Up and Down move to the layer above or below, F2 or a double-click renames it.
- A layer that holds a group or a character has an arrow: it opens the group's own layers, indented under it. Picking a part on the Stage opens the tree down to it. A group open here is open on the Dream Timeline too, and the other way round: opening it with the arrow on its block in the Sequencer opens it here, so a layer picked inside it is always in view in both. A group opens in the Sequencer in Compose, Perform and Keyframe alike, and so does a group inside it: click the arrow beside the name on its block. In Perform and Keyframe its own layers sit under the group's key lanes, each block with its own key lanes under it. With the Sequencer's track headers on, its own layers show under the group's track by name, one step in, with their eye and lock; click a name to pick its block, double-click to rename it.
- After picking one of a group's own layers, a click on the group's layer picks the group again.
- Drag a layer up or down to change the order; a line shows where it will go. Drop it between the layers of a group to move it into that group, or onto the middle of a layer that holds a group (the row lights up) to put it at the top of that group; drop it between top-level layers to take it out. Its blocks keep the frames they play at. A layer that would start before its new group, or run past its end, stays where it was.
- Drop a Library row on a layer to put it there at the Playhead; the blocks after it on the layer move along to make room. Drop it on the line between two layers, or under the last one, to put it on a new layer there. An action goes on the layer's block at the Playhead.
- **Folders** keep layers together. The folder button at the top of the panel (or **New Folder** in a layer's Folder menu) puts the active layer and the layers picked with Ctrl or Shift in a new folder, where the top one of them was. The folder's row heads its layers, which sit one step in; its arrow (or a click on the row) folds them away, and a double-click renames it. Drag a layer onto the middle of a folder or between its layers to put it in, and between layers outside it (or **Take Out of Folder**) to take it out; drag the folder itself to move it with all its layers. A new layer made between two layers of a folder joins it. Only the movie's own layers go in folders; a group keeps its own layers.
- A folder's **eye**, **lock** and **Timeline box** hide, lock or show in the Timeline every layer in it at once (a dash means only some are). Right-click the folder for **Opacity** and **Color Filter**, laid over each of its layers on the Stage and in what you export, as a swatch and a percent on its row; **Ungroup Folder** removes the folder and keeps its layers, **Delete Folder and Its Layers** removes both.
- **Folders in the Timeline.** In Channels and in the Sequencer a folder has its own row before its layers, tinted in its color, with a fold arrow, the folder sign and its name; its layers carry a band of the folder's color at their start. Click the row (or its arrow) to fold the folder's layers away or bring them back: a fold in the Layers panel, Channels or the Sequencer folds it in all three. A folded row marks where its layers have blocks. Double-click the row in Channels to rename the folder, and right-click it, in any of the three, for the folder menu. **Folder Color** on that menu (and in the Folder submenu of a layer's menu) gives the folder one of eight colors, or No Color; **Fold Folder** and **Unfold Folder** fold it.
- **Layer Color** (right-click a layer) gives it one of eight colors, shown as a dot in the panel. To draw frame by frame, choose **Vector Drawing** under the panel's plus button: it runs from the Playhead to the end of the movie and opens for drawing.
- Drag the bottom edge of the panel to make it taller or shorter.

### The frame grid

Each track is a layer, headed by its own band with the eye and lock at the start; each column is one frame. The header is inert, as a track header on the Dream Timeline is: it holds the layer's blocks and takes what you drop on it, and keys never sit on it. On the header row a block shows as a span of cells with a small bar at its last frame; its keys show on the block's own row in the tree below. A Vector drawing or a Flipbook shows each of its drawings as its own cel, frame by frame: an edged stretch of cells with a small white square where the drawing starts (outlined only when the drawing is empty) and a thin line while it holds. No pictures are drawn on the row.

The frame grid is the Timeline of the layers you picked: the active layer, every layer whose Timeline box is ticked, and every layer you Ctrl-clicked or Shift-clicked in the Layers panel, in the panel's order, and nothing else, so what you are animating is always in view. It is a list of channels, not a tree: each shown layer is one header row with its blocks, and under it one row per kind of key channel (Move and Scale, Opacity, Points and so on) that holds the keys of every block on that layer. A group's own layers do not open under it; tick them or pick them to show them, and their names say which group they are in (Layer 3 / Star). The arrow on a header hides or shows its channels. A layer with a color has a stripe of it. The layers button in the bar (**All Layers in the Timeline**, also on a channel's right-click menu) shows every layer the same way. Editing a group in place (double-click it) shows its own layers as before. Right-click a channel's name for **Hide Channel**, which takes that kind of channel (Opacity, say) out of the Timeline for every layer while it goes on animating, and **Show All Channels** to bring them back. Something dropped from the Library on a header goes on that layer at that frame; dropped on a block's row or one of its channels, it goes on that block. Clicking a layer inside a group, or a block on it, picks that part through its group, as clicking it on the Stage does, and picking a part on the Stage opens the tree down to it. Properties, the key channels, Insert and Remove Keyframe and Insert and Remove Frame then work on that part.

- The bar holds the same three modes as the Dream Timeline: **Compose**, **Perform** and **Keyframe** (Ctrl+1, Ctrl+2, Ctrl+3). Switching to Frames from Compose starts you in Keyframe, so what you change on the Stage is keyed; click Compose to go back to arranging.
- Click a cell to move the Playhead there and pick the block under it; drag a picked block to move it in time. Click or drag in the numbers to scrub. Double-click a block to open it.
- The wheel scrolls the layers; Shift with the wheel, or a sideways swipe, scrolls along the frames; Ctrl with the wheel (Cmd on a Mac) widens or narrows the frame cells about the frame under the pointer, out to the whole movie; Alt with the wheel makes the rows taller or shorter. The three zoom buttons in the bar, and Ctrl+-, Ctrl+= and Ctrl+0 with the pointer off the Stage, zoom out, zoom in and fit the whole movie.
- Playback loops in the frames you see, as in the Sequencer. To play the whole movie, fit it, or turn off **Loop only the visible region** in Movie settings.
- Every block is a clip with its own span. A new drawing made in Frames starts on the current layer at the Playhead and runs 10 frames, or 5 or 1 when the layer has less room before its next block. A **Vector Drawing** from the Layers panel's plus button runs to the end of the movie instead. Drag a block's right edge (the pointer turns to a double arrow) to lengthen or shorten it; hold **Alt** while you drag to retime it instead, so its keys and drawings stretch or squeeze in proportion. A retime stops before two keys or drawings would meet and at the next block on the layer.
- Click a layer's name to make it the current layer and pick its block at the Playhead (or its first block), so the layer, the block and Properties always agree. Double-click the name to rename it.
- A layer with keyed blocks has an arrow before its eye: click it (or right-click the layer, Show Key Channels) to open each block's row and one row per animated lane of that block, such as Move and Scale or Opacity. Each channel is one continuous track: a band across its keyed stretch, and between two keys the shape of the easing, rising from the left key to the right one (flat and dashed for Hold). A key's mark says its easing too: a diamond for Linear, a circle for a smooth ease, a square for Hold.
- A channel with several values, such as Move and Scale, has an arrow of its own: click it, or right-click its name and choose **Show Its Values**, for a row per value (X, Y, Scale X, Scale Y, Rotation, and Skew once it is keyed), with its number at the Playhead. The keys there are that value's alone: pick, drag, stretch, ease, loop, copy or delete them without touching the others, and double-click one to type its number. A key on the channel's own row is all its values together.
- Click a key to pick it and go to it. Ctrl-click (Cmd-click on a Mac) adds a key to the pick or takes it out. Shift-click picks every key from the last key you clicked to this one, across the channels between, as in a list of files. Drag from any empty spot (an empty part of a channel, a stretch of a layer with no block, or the space below the rows), or with Ctrl held (Cmd on a Mac) from anywhere but a key, to lasso keys across channels: a plain lasso picks what it takes, with Shift it adds to the pick, and with Ctrl or Cmd it flips each key it takes in or out. A block's own row takes all of its keys under the lasso. The lasso leaves the Playhead where it is; a click without a drag moves the Playhead there. Right-click an empty spot while keys are picked for Easing, **Copy Keys**, **Save Action** and Delete Key. The Split button in the bar (Ctrl+B), or Split at Playhead in a block's right-click menu, cuts the picked block in two at the Playhead. Click a channel's name to pick all its keys. Drag any picked key to move them all together in time; a drag stops where a key would leave its block or land on a key that is not picked.
- **Stretch keys in time.** Hold Alt and drag the first or the last picked key: the pick spreads out or squeezes together about the key at the other end, so the motion plays slower or faster. The keys keep their values and easing and land on whole frames. The drag stops before two keys would meet, before a key would leave its block, and before one would land on a key that is not picked. While you drag, the readout beside the pointer shows the span in frames and the percent of the old span, and a bracket over the frames shows the stretch. One Undo puts the keys back. The same works on the key lanes of the Sequencer, where Shift-click also picks a run of keys across lanes and tracks.
- The easing buttons in the bar (Linear, Ease in, Ease out, Ease in and out, Hold) set the easing of every picked key and light up when the picked keys share one. Right-click a key for the same easings and Delete Key; Delete removes every picked key.
- The plus button in the Layers panel opens the **Add new** list: Drawing, Vector Drawing, Flipbook, Text or an empty New Layer. What you pick goes on a layer of its own above the active one, or on the active one while it is empty and unlocked. The bin button deletes the active layer, and the layers picked with it, with everything on them (one Undo brings them back).
- **Right-click a block** for the block's own options: **Edit Drawing** for a Vector drawing (**Edit Flipbook** for a Flipbook, **Show Its Layers** for a group or character), **Cut**, **Copy**, **Paste**, **Duplicate**, **Delete Content**, **Copy Keys**, **Paste Keys**, **Split at Playhead**, **Add Effect** and **Save Clip**. **More** has Rename Content, Duplicate After, Hide or Show Content, Reverse Keyframes, Group, Ungroup and **Content Options**, the Sequencer's card with opacity, blend mode, mask and the rest. The options of the layer it sits on are in the **Layer** submenu at the bottom, so Delete Content and Delete Layer stay apart. Ctrl-click (Cmd-click on a Mac) adds a block to the pick or takes it out. With several blocks picked, a right-click on one of them keeps them all picked, and the menu has what works on all of them. On a touch screen, press and hold.
- **Right-click an empty part of a layer** for **Paste**, which puts the copied blocks on that layer at the Playhead, and for the layer's options.
- **Right-click a layer's name**, there or in the Layers panel, for the layer's options: **Paste**, **Select All Keys on Layer**, **Copy Keys**, **Paste Keys**, Rename, Duplicate, Clipping Mask, Layer Color, the **Timeline** menu (Show in Timeline, Show Only This Layer in Timeline, Show Key Channels, All Layers in the Timeline), Folder, New Layer, Delete Layer, Group and Ungroup. When the layer's picked block is at the Playhead, a **Content** submenu with the block's name has the block's options. With several layers picked, a right-click on one of them keeps the pick, and Delete Layer takes them all.
- Right-click a channel's name for **Select Channel Keys**, Easing, Copy Keys, Paste Keys, Save Action, **Show Its Values**, Hide Channel and Show All Channels. On a channel none of whose keys is picked, Copy Keys takes all of them. Right-click picked keys for Easing, **Cut Keys**, **Copy Keys**, **Paste Keys**, **Reverse Keys**, Save Action and Delete Key. See Copying keys, under Keyframes and easing, for where pasted keys go.
- With a part inside a group picked, the right-click menu on the part has **Cut**, **Copy**, **Paste**, **Duplicate**, **Delete Part**, **Copy Keys**, **Paste Keys**, **Split at Playhead** (Ctrl+B, Cmd+B on a Mac), **Hide Part** and **Move out of group**. They act on the part alone and stay inside its group, and so do the keys. In the Layers panel they are in the Content submenu. Split at Playhead cuts the part's own block in two at the Playhead, at any depth of group; with no part picked, it cuts the picked block. Clicking a group's row or block after one of its parts picks the group again, and its row stays in Channels.
- **Groups inside groups.** Pick a layer inside a group, Ctrl-click or Shift-click the others beside it, and choose **Group** (Ctrl+G) from the right-click menu. Only the picked layers move into the new group, which stays inside the first one and is moved and keyed on its own: eyes and a mouth that turn together inside a head. The Sequencer does the same with the blocks and layer names of an open group. **Ungroup** takes an inner group apart. On the Stage, a double-click goes one group deeper each time.
- **Remove Keyframe** (Shift+F6) takes out the key you last clicked in a key channel; with none clicked, every key of the block at the Playhead, and in a Vector drawing or a Flipbook the drawing that starts there (the one before holds over its frames). The block keeps its span.
- **Insert Keyframe** (F6) sets a key at the Playhead for the block there: its place, size and turn (a Move and Scale lane when it has none) and every other lane it has. Then move, scale or turn the block on the Stage to change that key. In a Vector drawing it starts a new drawing copied from the one showing. On an empty cell it starts a new Vector drawing there, as a short clip, and opens it with the brush.
- **Blank Keyframe** (F7) starts an empty drawing at the Playhead in a Vector drawing or a Flipbook.
- **Insert Frame** (F5) adds a frame at the Playhead: the drawing there holds one frame longer, and the keys and blocks after it on the layer move one frame later. The movie grows when the layer runs past its end. On an empty frame just after a block, that block holds one frame longer; on any other empty frame a new Vector drawing starts there as a short clip. **Remove Frame** (Shift+F5) takes the frame at the Playhead out, and what comes after moves one frame earlier.

### The Timeline's tabs: Channels, Sequencer and Graph

The tabs at the start of the Timeline's bar change what it shows; each bar has its own copy of them, and the choice is kept.

- **Channels** (Alt+1) is the frame grid: the blocks and key channels of the active layer and the ticked and picked ones.
- **Sequencer** (Alt+2) shows every layer's blocks as spans on a time ruler, with the sound, markers, scenes, transitions, the Camera lane and the Perform recording, as the Dream Timeline did. Move, trim, split, retime and arrange whole blocks there. In Perform and Keyframe every block shows its key lanes under it, the blocks inside opened groups too: the picked block's in color, the others' in grey. Click a key of any of them to pick it; Ctrl-click, Shift-click and a Shift-drag around keys pick keys across lanes, groups and layers. In a closed group a picked part shows its lanes in the place of the group's.
- **Graph** (Alt+3) opens the curves of the picked block over the Sequencer, also of a part inside a group. With nothing keyed picked, it says so. It moves like the Sequencer: the wheel or a two-finger swipe pans (sideways along time, up and down along the values), Shift turns a mouse wheel sideways, Ctrl+wheel (Cmd on a Mac) or a pinch zooms time at the pointer, and Alt+wheel zooms the values at the pointer. Hold Space and drag, drag with the middle button, or Alt-drag an empty spot to pan; a plain drag on an empty spot picks keys in a box. The zoom buttons at its foot work on the Graph while it is open: the sideways ones zoom or fit time, the up-and-down ones zoom or fit the values (their tooltips say so), and Ctrl+=, Ctrl+- and Ctrl+0 do the same. Double-click the plot, or press **Fit**, to fit both. A picked key is filled; the key that only shows its handles has a ring. With keys picked, Delete, Ctrl+C and Ctrl+X act on those keys, and with none picked on the block. Right-click a key for Easing, Cut Keys, Copy Keys, Paste Keys and Delete Key.
- **Schematic** (Alt+4) shows who follows whom as nodes: the **Table** at the start, a node for every block on the movie's own layers, and the **Camera**. A block that follows nothing hangs from the Table by a dashed link; a block that follows another is linked from it; the Camera is linked from the block it follows. Drag from a node's right dot onto another node to make that block follow it (onto the Camera to have the camera follow it); drag from a node's left dot onto another node to follow that one, or onto the Table to follow nothing. The block stays where it shows at the Playhead. Click a link and press Delete (or right-click it, Delete Link) to take it off. Each node carries its layer's eye, lock and color, and a folder's layers sit in a box with its name. Click a node to pick its block, double-click to rename it, right-click for Follow Nothing, Camera Follows This, Cut, Copy, Paste, Duplicate, Rename, Focus on Current, Fit to Window and Delete Content (several picked blocks stay picked). Right-click an empty part for Paste, Fit to Window and Reset Layout. Drag nodes to arrange them (their places are saved with the movie; **Reset Layout** in the bar puts them back), drag the background to pan, and use the wheel to zoom.
- **FX** in the Schematic's bar switches to the FX Schematic. Each block is a row: the block, then its effects in the order they apply, ending at the **Output**, which is what the movie shows. Right-click a block for **Add Effect**, **Remove All Effects** and the same Cut, Copy, Paste, Duplicate and Delete Content. An effect's switch turns it off and keeps its settings and keys. Drag an effect along its row to apply it earlier or later, or right-click it for **Effect On**, **Apply Earlier**, **Apply Later** and **Remove Effect**. Click an effect and press Delete to remove it. **Stage** goes back to who follows whom.
- **Parent** in the Schematic's bar shows only who moves with whom, as Transform, **Parent** sets it, with no Table and no Camera. Every node carries the name its layer has in the Layers panel; the smaller line under it says what the block is, and which frames it plays where a layer has several blocks. What a layer moves with is to its left, what moves with it to its right.
  - **Drag a layer onto another** to make it follow that one. The layers it can follow stay bright while you drag, the others go dim. Dragging from a dot to a node does the same: from the right dot the other one follows, from the left dot this one does. The block stays where it shows at the Playhead.
  - **Drag its left dot to an empty place** to make it follow nothing, or click a link and press Delete, or choose **Follow Nothing** from the right-click menu.
  - Ctrl-click (Cmd on a Mac) or Shift-click nodes to pick several; drag one of them and all of them follow.
  - The arrow on a group opens its parts in a box of their own, as it does in the Layers panel. A part can follow another part of its group; a layer of the movie can follow a part of any group.
  - The arrow on a block with a skeleton shows its bones. Drop a hat on the head bone and it goes with the head. With the bones or the parts closed, the smaller line says which one a layer follows.
  - Double-click a node to rename its layer. The right-click menu has **Rename Layer...**, Cut, Copy, Paste, Duplicate, Focus on Current, Fit to Window and Delete Content.
  - The nodes place themselves and fit the view until you pan or zoom.

![The Parent view of the Schematic: a character opened, with its head, arms and legs linked to the body, the mouth to the head and each hand to its arm.](img/schematic-parents.webp)

### Frame by frame

Edit Drawing and Edit Objects open any Vector drawing, in a group or not, and also one on a hidden or locked layer. Hiding or locking the layer of an open drawing does not close the Vector Studio: a hidden drawing leaves the Stage, a locked one cannot be changed, and a note over the Stage says which layer it is, with **Show Layer** or **Unlock Layer**. With the Playhead before or after the open drawing's block, the drawing leaves the Stage in the same way, and the note's **Go to Drawing** moves the Playhead to it. Where Auto Drawing can add a drawing, the note says **No drawing here** and you can draw at once (see Auto Drawing). The layers above the drawing stay above it while it is open.

While a Vector drawing is open for drawing (double-click it, press Edit Drawing, or add a **Vector Drawing** with the Layers panel's plus button), the Timeline's bar shows which drawing is under the Playhead and four controls:

- **New Frame** (Alt+F7) starts an empty drawing one interval after the Playhead and moves the Playhead there; **Duplicate Frame** (Alt+F6) does the same with a copy of the drawing showing. When the drawing is too short for it, it is lengthened so the new drawing holds a full interval.
- **Delete Frame** takes out the drawing under the Playhead; the one before holds over its frames.
- The interval (1s, 2s, 3s or 4s) is how many frames each new drawing holds: on ones, twos, threes or fours. It is kept for next time.

Each drawing shows in the Channels tab as its own cel, and Onion skin shows the drawings before and after it.

You need none of these to start the next drawing: move the Playhead and draw. **Auto Drawing** adds the new drawing by itself (see Auto Drawing under Vector drawings).

### Build in Frames

The person button at the foot of the tools column opens the Build panel (characters, actions, starter scenes, props, effects, Create and the camera) between the tools and the Stage, so a character can be added without leaving Frames. The button again closes it; Frames remembers which you chose. While a vector drawing is open, the tools column gives way to the vector tools; the same button in the title bar opens and closes the panel there. With the panel open, the shape bar sits over the Stage, beside the panel.

### The shape bar

While a block of the current layer is picked, a bar sits over the top of the Stage. With a Vector drawing open (double-click it, or press **Edit Drawing**) and shapes selected with the Selection tool, it combines them with the Vector Studio's shared operations:

- **Add** joins them into one (Pathfinder Unite). **Subtract** cuts the upper ones out of the lowest one. **Clip** makes the lowest one a clipping mask for the ones above it, as Rive does: they show only inside it, over its fill and under its stroke. In the Vector Studio, click anywhere on that stroke to pick the mask; the art inside it is picked only where it shows.
- **Blend** makes a blend between them, as the Blend tool does.
- **Merge** is Pathfinder Merge. **Weld** joins two selected brush strokes into one line at their nearest ends, and **Split** cuts a selected stroke in two, as the Brush Strokes panel's buttons do.
- **Raise** and **Lower** move the picked shapes one step up or down in the drawing. With no drawing open they move the picked block's layer up or down, so it draws over or under the others.

### Properties, Objects and the Library

Properties shows the picked block's name, place, scale, Scale X % and Scale Y % (each way on its own, for a squash or a stretch), Skew X and Skew Y (in degrees, up to 85 either way), turn and opacity at the Playhead, where it starts and how long it is. A value you type on a block with Move and Scale keys sets a key at the Playhead in Keyframe and Perform; in Compose it moves, scales or turns the block's whole motion. On a block without keys, Compose moves the block itself, and Keyframe and Perform start its keys at the Playhead with the pose it shows, as a drag on the Stage does, so a value at another frame animates between the two. With nothing picked, Properties shows the movie's size, frame rate and length.

- **Key buttons.** Each value has a small diamond after it: filled where that value has a key at the Playhead. Click it to add a key there with the value shown, or to remove the one that is there. The Playhead has to be inside the block.
- **Drag to change a value.** Drag a number's label left or right to change it; Shift takes bigger steps. The whole drag is one Undo step. A click on the label without moving puts the cursor in the field.
- **Effect settings.** Pick an effect's key in Channels (or click the effect's channel name), or in the Sequencer, and Properties shows that effect's settings at the Playhead, each with its key button, and the block's own settings step aside.
- **Add Effect** is on the right-click menu of a block in the Sequencer and in Channels, and of a channel. It lists every effect, as Schematic does, and adds it to the picked block. The effects come in groups: Deform (Warp, Distort and Bones), Color, Blur and Sharpen, Light and Shadow, Stylize, and Keying. Warp, Distort and Bones open their card and their handles on the Stage, as they do from the Action menu. Without a right-click, the same list is the **Layer FX** part of the Build panel's Effects tab (see Scene effects and layer effects).
- In Schematic, Properties is read-only (keys do not show there); a note says to pick Channels or the Sequencer to change values.

Objects lists what is on one layer in time order: each block with its frames, and under a Vector drawing or a Flipbook each of its drawings. Click a block to pick it, a drawing to go to where it starts. The picked block is marked, inside a group too.

- A group has a fold arrow. Open, it lists the group's own layers, not their blocks, so blocks with the same name on different layers are never mixed up. Click one of those layers (or pick it in the Layers panel) and Objects lists that layer's blocks; its name shows at the top after the group's (Group › Layer 2), with an arrow back to the group. A group open in Objects is open in the Layers panel and on the Dream Timeline too.
- Each block and each of a group's layers has an eye that hides or shows it on the Stage and in what you export (Undo brings it back). A hidden one is dimmed.

**The objects of a Vector drawing.** A Vector drawing's layers, groups, masks and objects have one panel: the Vector Studio's **Objects** panel, the one FormPath has. Pick a Vector drawing and Objects here shows **Edit Objects in the Vector Studio**, which opens the drawing at that panel; double-clicking the drawing's row does the same. The layers belong to the whole Vector block, so every drawing in it, and each new drawing, has the same layers.

In Frames, **Select Strokes** on the left toolbar opens the picked Vector drawing, or the one on the current layer at the Playhead, straight on the Vector Studio's Selection tool, so one click picks a line on the Stage. The Layers panel's right-click menu has **Clipping Mask** too: the layer then shows only where the layer below it draws.

The Library lists what the movie holds: what you saved, its symbols, its drawings and Flipbooks, its groups and characters with their number of parts, and its pictures, video, sound and fonts with how many times each is used. Click a row to pick the block that uses it.

- **Save Action** keeps keys as a named action: the keys picked in the key channels (a channel's name picks one property), or with none picked all of the picked block's keys. Double-click the action to put it on the picked block from the Playhead: the keys keep their timing, the motion starts where that block is, and the block grows when the action runs past its end.
- **Save Drawing** keeps a copy of the picked Vector drawing, Drawing or Flipbook with all its drawings. Double-click it to place a new block of it at the Playhead on the current layer.
- **Save Clip** (also on a block's right-click menu in Channels) keeps a copy of the picked block as a clip: its span, its drawings and its keys. Dragging a block from the frame grid onto the Library's tab or pane does the same; the block stays where it was. Double-click a clip to put it on the current layer at the Playhead.
- Drag any row onto the frame grid or the Layers panel: a saved item, a symbol, a drawing, group or character of the movie (a copy of it is placed), or a picture, video or sound file (a new block of it). While you drag, the layer and the frames the row would take light up in the grid. A row dropped on a layer goes in at that frame, or right after the block that is there, and the later blocks on the layer move along to make room; dropped on the layer names it goes in at the Playhead, and dropped under the last layer it goes on a new layer. An action dropped on a block puts its keys there from the frame you drop it on. A locked layer refuses drops and says so. Inside a group opened in place, drops go on the group's own layers.
- Drag a block from the frame grid to the Library tab to save it as a clip: as soon as the pointer leaves the grid the block goes back where it was, and the Library tab lights up.
- Right-click a saved item to use, rename or delete it. After a click on a saved item, the Delete key deletes that item, not a block.

### Moving animated content in Compose

In every mode the box on the Stage sits on the picture a block draws at the Playhead. In Compose, dragging, scaling or turning a block that has Move and Scale keys moves, scales or turns its whole motion, as if the block sat in a group of its own: the path and its curves scale and turn with it about the anchor, every key follows, and no key is added. There is no need to put the block in a group first. A side node stretches the motion along the block's own axes. To change one pose, use Keyframe.

## Vector drawings

A Vector Drawing (Content > Vector Drawing, or the Brush in the Frames tools column) holds strokes and fills rather than pixels, so they stay sharp at any size and stay editable: you can pick a stroke again, recolor it, move it or bend it. A Drawing you paint with brushes stays as it was; the two sit side by side.

Double-click a vector block, or use Content > Draw on Vector Drawing, to open it in the **Vector Studio**. Done or Enter closes it. Escape cancels what the tool is doing, then leaves an isolated group, then clears the selection; it never closes the Studio or its floating tool panel.

The Vector Studio's tools are formvector's, the vector library FormMorpheus shares with FormPath, so they are the same tools as FormPath's, with the same icons, names, shortcuts and settings, grouped the same way. A drawing in a block is a vector document: brush strokes, paths, shapes, text, fills and gradients, on the block's object layers.

- **The tool rail** takes the place of the Frames and Dream tools column, in the same spot and at the same width, so opening a drawing moves nothing: not the Stage, and not the Build panel when it is open. Related tools share a slot, as in FormPath: the slot shows the last one you used, and a press held on it or a right-click lists the others with their keys. The ••• slot at its end holds the tools you hid and **Edit Toolbar...**, which hides or shows whole slots. The rail is one column by default; the chevron at its top switches to two columns and back, as in FormPath, and the choice is kept. In two columns the slots sit in pairs, row by row, and each family of tools starts a new row under its separator, so related tools stay together. When the tools do not fit the rail's height, they scroll with the wheel or a trackpad, and while more tools are below the bottom fades with the same chevron pill as a long menu; it goes at the end. Picking a tool by its key scrolls its slot into view, ••• is always the last slot, and Fill and Stroke and the drawing mode stay fixed below the tools.
- **Floating tools.** Drag the grip at the top of the rail out past its edge, or right-click the rail's top and choose **Float Tools** (also in the Window menu), and the rail becomes a floating panel you can move anywhere in the window; the Stage (and the Build panel, when it is open) takes the rail's room. To put it back, drag it by its title row to the window's left edge (the spot lights up), double-click its title row, press its pin button, or choose **Dock Tools**. Its place, its columns and whether it floats are kept.
- **Fill and Stroke** sit at the foot of the rail. Click one to make it the one colors go to; double-click it for the Color Picker. The small arrow (Shift+X) swaps them, the small squares (D) set black on white, and the three buttons under them (, . /) make the active one a color, a gradient or none. The button below them cycles **Draw Normal**, **Draw Behind** and **Draw Inside** (Shift+D).
- **The option bar** along the top shows the settings of the tool in use, exactly as FormPath's: the Vector Brush's Preset, Size, Steadying, Smoothing, Taper, Brush Style, Auto Close, Auto Fill, Draw as Paths and Convert to Path, the Magnet's Radius, the shape tools' corners, sides and points, and so on. When the window is too narrow, the row scrolls sideways.
- **Which tool works on what.** Every tool knows what it acts on: paths, brush strokes, live shapes, text, symbols, groups and so on. A tool that cannot act on the selection, or on the drawing when nothing is selected, is dimmed in the rail, and its tooltip says why (for example "Symbol Shifter Tool acts on symbols; this drawing has none"). It can still be picked; the option bar then shows the same reason, and a press on the Stage shows it again instead of doing nothing. Where one click makes it work, the option bar offers it: **Convert to Path** when the tool works on paths and the drawing has brush strokes, **Convert to Stroke** when it works on brush strokes and the drawing has paths. Tools that draw new things are dimmed only while the object layer is hidden or locked.
- **The animation bar** under the option bar has FormMorpheus's own controls: the previous and next drawing (Alt+, and Alt+.), New Drawing (F7), Copy Drawing (F6), the Auto Drawing list, the hold, Reverse, In-between, the onion skin with its Before and After counts, Light Table, Animate Points and Remove Point Key, the panels button and Done.
- **The panels** dock down the right of the Stage: **Color**, **Swatches**, **Swatch Libraries**, **Stroke**, **Brushes**, **Brush Libraries**, **Pattern Options**, **Gradient**, **Linked Palette**, **Style Palette**, **Brush Strokes** and **Objects**. See The drawing panels below.
- **Keys.** While the Studio is open and the Stage has the focus, the tools' keys are FormPath's: V Selection, A Direct Selection, P Pen, N Pencil, B Paintbrush, Shift+F Vector Brush, Shift+E Eraser, Shift+K Magnet, Shift+W Width, I Eyedropper, G Gradient, K Fill Regions Bucket, H Hand, Z Zoom and the rest, as each tooltip shows. These letters keep their FormMorpheus meaning everywhere else (the Timeline, the Stage with no drawing open). Inside the Studio, Shift+Q is the flip (it was Q, now Lasso's) and Animate Points has its button only (Shift+K is the Magnet's). Space held pans the Stage, the arrows nudge a selection, and Ctrl+C, Ctrl+X, Ctrl+V and Ctrl+A copy, cut, paste and select within the drawing. Delete takes the selected objects out; with nothing selected it does nothing. After a dialog, a list or a number field closes, these keys work again at once. While the Timeline has the focus its own keys come first (Delete there deletes the block), and a tool's key that it does not use still picks the tool.
- **A turned, stretched or slanted block.** The Studio draws over the block exactly as the movie places it, with its Rotation, Scale X and Y and Skew X and Y and the Stage's own turn, so points, handles, the Magnet circle and the lit line sit on the drawing. Handles, anchor squares, the Magnet circle and the selection lines keep FormPath's size and shape however the block is stretched or slanted; the Free Transform and Perspective Grid widgets sit beside the drawing, upright.
- **Lines keep an even width.** The outline of an oval in a stretched or slanted block is as wide at the top as at the sides, and stays so while you turn it, in the Studio, on the Stage and in exports. Pencil, Paintbrush, Vector Brush and Blob Brush lines too. The outline of live text still stretches with its block.
- **Exact values.** As in FormPath, Enter, a double-click on the tool or an Alt-click opens Rotate, Reflect, Scale or Shear with typed values (Copy makes a transformed copy); a click without a drag with a shape tool asks for its size; a double-click on a corner widget opens Corners; and the Width tool's Width Point Edit, the graph tools' Graph Data and Graph Type, and the Perspective Grid's Define Grid, Attach, Release, Match Plane and Edit Text all work. Every dialog previews on the drawing and is one undo step.
- **Text.** The Type tools (T and their group) set point text with a click and area text with a drag; double-click text with Selection to edit it. **Font** lists FormMorpheus's fonts, the bundled ones first, and a font loads the first time text uses it, so it may show in a plain face for a moment.
- **Pattern swatches** show the pattern itself, small and repeated.

The tool groups, top to bottom, as in FormPath:

- **Selection** (V), **Direct Selection** (A) and **Group Selection**; **Magic Wand** (Y) and **Lasso** (Q). Direct Selection picks points and handles and also the lines between them: a line lights up under the pointer, a click picks its two points, a drag moves a straight line and bends a curved one.
- **Handles** (1.9.0). With points picked, the option bar of Direct Selection, the Lasso and the Anchor Point tool says how the two handles of a point go together. **Straight** has none. **Mirrored** keeps them opposite and as long as each other. **Asymmetric** keeps them in one line, each with a length of its own. **Detached** lets each go where it likes. It works on several points at once and stays with the point. A double-click on a point switches between Straight and Mirrored, and Alt with a drag parts the handles.
- Points and handles are larger than before 1.9.0 and are taken from farther away: the one nearest to the pointer. On a touch screen they are larger still.
- **Freehand selection.** **Select by** in the option bar of Selection and Direct Selection is **Rectangle** or **Freehand**, the same choice for both, and it is kept. With Freehand, drag a loop from an empty spot: Selection picks the objects that lie wholly inside it, Direct Selection the points. Shift adds to the selection and Alt takes away. A brush stroke counts by its centre line, so its thick edge may cross the loop. **Include Intersection**, on Selection, also picks the objects the loop only touches. A selected brush stroke shows its centre line.
- **Pen** (P), **Add Anchor Point** (=), **Delete Anchor Point** (-), **Anchor Point** (Shift+C) and **Curvature** (Shift+~); **Line Segment** (\), **Arc**, **Spiral** and the two grids; **Rectangle** (M), **Rounded Rectangle**, **Ellipse** (L), **Polygon**, **Star** and **Flare**. A shape stays a live shape, with its corners, sides or points in the option bar, until a path tool changes its points.
- **Pencil** (N), **Shaper** (Shift+N), **Smooth**, **Path Eraser** and **Join**; **Paintbrush** (B), **Blob Brush** (Shift+B) and the **Vector Brush** (Shift+F); **Eraser** (Shift+E), **Stroke Eraser** (Shift+Z), **Scissors** (C) and **Knife**.
- The **Paintbrush** paints with the brush chosen in **Brush** in the option bar: **Basic**, or one of FormPath's starter brushes: 3 pt. Round, 5 pt. Flat, Ink Taper, Leaf Art, Dot Scatter, Star Scatter, Dash Dot Pattern and Round Bristle. The stroke's Weight sets how large they are. Your own brushes are in the list too; see Brushes of your own below.
- **The line shows as it will be.** The Pencil, the Paintbrush, the Blob Brush and the Vector Brush show the line in its width, color and brush while you draw it, and a ring at the pointer shows the width before you start.
- **The erasers** erase while you drag, and a ring shows their size ([ and ] change it). One drag is one Undo step, and Escape while you drag puts the drawing back. The Eraser cuts everything it crosses, brush strokes, paths and shapes, or only what is selected. The Stroke Eraser's **Erase** list sets what is cut. A shape with a fill and a line stays closed: its line then runs along the cut too. An eraser never adds a drawing: on a held frame it erases the drawing that holds there, so that drawing changes on all its frames.
- The **Vector Brush** draws a brush stroke whose width follows pen pressure (with a mouse, speed thins it): **Preset** (Ink, Brush, Pencil, Marker), **Size**, **Brush Style** (Plain, the styles of the drawing's Style Palette, your own from My Styles, and the built-in ones: Tapered, Rough, Calligraphic, Dashed, Zigzag, Wavy, Dots along, Stars, Hearts, Leaves, Diamonds, Flowers, Drops and Mixed shapes, which come into the Style Palette with their first stroke), **New Style**, **Steadying** (Smooth, Rope or Off) and **Smoothing**, **Taper**, **Auto Close**, **Auto Fill** and **Draw as Paths**. A stroke stays a stroke, with its centre line and widths, until **Convert to Path** in its option bar makes it an editable outline. Shift as you press draws a straight line.
- The **Blob Brush** draws with the same options and turns each line into a painted shape at once. A line that touches shapes of its color becomes one with them. It keeps its own settings and starts plain: one width, with **Steadying**, **Taper**, **Auto Close**, **Auto Fill** and **Snap** off.
- **Auto Close** joins a line that ends near its start, and **Auto Fill** gives it the Fill color. Ticking Auto Fill ticks Auto Close too. In both brushes the fill reaches the middle of the line, so no gap shows when you stretch or squash the shape.
- **Rotate** (R), **Reflect** (O), **Scale** (S), **Shear**, **Free Transform** (E), **Pin Warp** (J), **Reshape** and **Width** (Shift+W); the warp group: **Warp** (Shift+R), **Twirl**, **Pucker**, **Bloat**, **Scallop**, **Crystallize**, **Wrinkle** and the **Magnet** (Shift+K).
- **Width** makes a stroke thicker or thinner in one place. Press on the line and drag away from it to add a point there, and drag the point's handles to change it later; with Alt only one side changes. The **Cap** and **Corner** set in the Stroke panel stay. A cap is as wide as the line is at that end, so only a change at the end itself changes it.
- The **Magnet** pulls every point inside its circle along with a drag, fully at the centre and less towards the edge, and adds no points (unlike the warp tools, which add points as they push). **Radius** in the option bar, [ and ] or an Alt-drag set the circle. One drag is one undo step, **Undo Magnet**; a drag with no point inside the circle changes nothing and adds no step (a straight brush line has points at its ends only, so press near one). With Animate Points on, a drag keys the moved paths at the Playhead.
- **Eyedropper** (I), **Measure** and **Dimension** (Shift+I); **Gradient** (G) and **Mesh** (U); **Shape Crafter** (Shift+M), **Fill Regions Bucket** (K), **Fill Regions Selection** (Shift+L), **Fill** (Shift+Y), **Close Gap** (Shift+U) and **Interlace** (Shift+J); **Perspective Grid** (Shift+P) and **Perspective Selection** (Shift+V); **Blend** (W); **Symbol Sprayer** (Shift+S) and the symbol tools; the graph tools; the **Type** tools (T) and **Glyph Touch** (Shift+T); **Artboard** (Shift+O); **Hand** (H), **Rotate View** (Shift+H) and **Zoom** (Z). Hand, Zoom and Rotate View move the FormMorpheus Stage.

**Brushes of your own.** The brush tools take them and keep them for every drawing and movie on this computer.

- **For the Paintbrush**, press **New Brush** in its option bar and pick a type. **Calligraphic** is a nib with an angle, a roundness and a size; **Bristle** is a paint brush of many hairs. **Scatter**, **Art** and **Pattern** are made from your own artwork, so select that first: Scatter throws copies of it along the line, Art stretches it over the whole line, and Pattern repeats it as tiles. A line drawn with the Vector Brush is artwork as well. The next window shows the brush while you set it up. **Brush Options** opens the same window for the brush in use, and lines painted with it change with it.
- **For the Vector Brush and the Blob Brush**, press **New Style** in the option bar and pick a kind. It starts from the style in use, so to change Zigzag a little, choose Zigzag first. **Selection stamp** makes a brush of the artwork you have selected.
- **Keep in My Brushes** and **Keep in My Styles** in those windows are on at first, so the brush is in the list of every other drawing too. Turn it off for a brush only this drawing needs. A brush in My Brushes is taken out with **Delete Brush** in the Brush Libraries panel, a style with **Keep in My Styles** in the Style Palette.
- **To give brushes to someone else**, use **Save Brushes...** in the Brush Libraries menu. The file (`.fpth`) opens in FormMorpheus and in FormPath with **Open Brush Library...**.

**Filling a shape you drew, and moving it.**

1. Double-click the **Fill** square near the bottom of the tool rail and choose a color. It starts out white, which cannot be seen on a white page.
2. Press Shift+Y for the **Fill** tool and click inside the shape. Shift with a drag fills every closed shape in the loop you draw. The fill goes up to the middle of the lines, so none of the page shows between line and fill when you change the shape's size. A shape filled before version 1.13.0 keeps its old edge: delete that fill and fill the shape again.
3. If it says that there is no closed area, the outline has an opening. Set **Fill gaps** to Medium or Large and click again. For a wider one, take **Close Gap** (Shift+U) and drag across the opening from one line end to the other, then fill.
4. Drag the shape with **Selection** (V): the line and its fill move together. Press anywhere but on the small cross in the middle, which is the point the shape turns about. Where several lines make the outline, double-click the fill first, which selects it with all of them.

A color you choose while such a shape is selected goes to its fill, and the Stroke color to its line. **Direct Selection** (A) and **Group Selection** pick the line or the fill alone. **Auto Fill** in the option bar of the Vector Brush and the Blob Brush fills closed shapes as you draw them.

![The Blob Brush's option bar with Preset, Size, Brush Style, New Style, Steadying, Taper, Auto Close, Auto Fill and Snap, above two closed shapes that were filled as they were drawn and an open line.](img/blob-brush.webp)

**Where the 0.91.0 tools went.** Select Strokes is Selection, Edit Points is Direct Selection, Line Width is Width, Draw Behind is the drawing mode, Round, Grow, Shrink and Reverse are the corners and Offset Path and Reverse Path Direction of the shared tools, Add, Subtract, Intersect, Exclude and Merge are Pathfinder, and Direct Selection keeps its **Falloff** in the option bar. These came into the shared tools from FormMorpheus: **Fill** (Shift+Y) and **Close Gap** (Shift+U) in the Shape Crafter group, where Fill fills the closed area under a click, bounded by brush strokes and paths, with **Fill gaps** for openings, and Close Gap draws the invisible gap line that lets it close one; the **Stroke Eraser** (Shift+Z) in the Eraser group, with the old Eraser's **Erase** menu (Cut Everything, Cut Lines, Cut Fills, Cut Picked, Whole Lines); **Snap** in the Vector Brush's option bar, which joins a new line's ends to nearby points and lines (see Snap below); and the **Brush Strokes** panel with Smooth Lines, Thicker, Thinner, Weld, Split, Merge, Convert to Path and **Convert to Stroke**.

- **Frame by frame.** The animation bar's tools for a run of drawings:
  - **Hold.** The minus and plus buttons beside the frame count make the drawing under the Playhead hold one frame less or one frame more; the drawings after it move along.
  - **Reverse** puts the drawings in the opposite order, so the action plays backward. Each drawing keeps its own hold.
  - **Onion skin.** With the onion button on, **Before** and **After** set how many drawings show around this one (up to 5 each). They use the movie's onion colors and fade the further away they are. The counts are the same ones as in the movie's onion settings.
  - **Light Table** washes out everything else on the Stage, so only the drawing you are working on, and its onion skins, stand out.
  - **Flip.** Hold Shift+Q to roll through the two drawings before this one and this one, over and over, to check the motion. Let go and the Playhead comes back.
  - **In-between.** Makes drawings between the drawing under the Playhead and the next one and puts them after this one. Pick how many (1 to 5) and the spacing: **Even**, **Ease Out of This** (bunched near this drawing, so the move starts slowly), **Ease Into Next** (bunched near the next one, so it arrives slowly) or **Ease Both**. Each line is matched to the line of the next drawing that sits in the same place within the drawing, is about as long, and is a loop if it is a loop; they blend in shape, width, color and taper. Fills and paths blend the same way when their outlines are alike. Anything with no partner fades out or in. When this drawing holds long enough, its frames are shared with the in-betweens so the timing stays the same; otherwise each in-between holds one frame. The in-betweens are ordinary drawings: change them as you like.
- **Snap.** A small box at the pointer shows where a line will start or end on another line. **Snap** in the option bar of the Vector Brush, Pencil, Paintbrush, Eraser and Stroke Eraser sets how near is near enough: **Off**, **Low**, **Medium** or **High**. It is one setting for all five and starts at Low. The Blob Brush has a Snap of its own, which starts at Off. The ends of lines and the points of paths come first, then the nearest place on a line. A line you bring back to its own start shows the box there too. For an eraser the box shows where the erasing begins, on something that eraser can cut. With Off, no box shows and nothing is pulled.
- The other shared tools snap as FormPath's do: to points, paths and their crossings, with smart guides showing where.

A vector block can hold a sequence of drawings, one after another in time. **New Drawing** (F7) starts an empty drawing at the Playhead and **Copy Drawing** (F6) starts one with a copy of the drawing before it; each drawing lasts until the next one begins, and the last lasts to the end of the block. The arrows step between drawings, and **Onion skin** shows the drawings before and after, faintly, while you draw. In Frames, F5 on a vector block makes the drawing at the Playhead last one frame longer, and the frame grid shows each drawing as its own exposure. The Frames shape bar adds Clip, Merge, Blend, Weld, Split, Raise and Lower (see The shape bar).

File > SVG as Vector Drawing brings in an SVG file as a new vector block: its filled shapes become fills (holes included) and its outlined shapes become strokes, fitted to the movie. Pictures and text in the file are left out. File > Drawing as SVG (also on the block's right-click menu) saves the drawing at the Playhead as an SVG file.

### Auto Drawing

With **Auto Drawing** on, you make a new drawing by drawing. Move the Playhead and draw with any tool that makes something new:

- In the middle of a held drawing, that drawing ends there and a new, empty one takes the rest of its hold. Your line goes on the new one.
- Before or after the drawing's block, the block grows to the Playhead and the new drawing starts there. Before the block it holds until the first drawing; after the block, the frames between show nothing. This needs free room on the layer, up to the next block.
- On a drawing's first frame, and anywhere on an empty drawing, you draw into that drawing.

Set it with Content > **Auto Drawing** or the button beside New Drawing in the animation bar: **Off**, **Empty Frames** (only before and after the block) or **Empty and Held Frames**, which is how it starts. The choice is kept, and it counts for Flipbooks too (see Flipbooks and onion skins).

The new drawing and its first line are one Undo step, and a press that leaves no mark adds nothing. A line that goes on with a path you are drawing stays in its drawing. Erasing, selecting and filling never add one. While Animate Points is on, and in a drawing whose points move, you draw into the held drawing. A retimed block gets no new drawings.

### Editable paths

Besides brush strokes, a drawing holds paths, compound paths, live shapes, text and groups, each with its own fill and stroke, as in FormPath. The Pen and the shape tools make paths; the Vector Brush makes brush strokes, which Convert to Path turns into paths. Everything here works as FormPath's manual describes its tools, since the tools are the same ones. The Pen in the Frames tools column opens the picked Vector drawing (or a new one) with the Pen.

### Point animation

A path can move point by point inside one drawing, without new drawings: its points, and their handles, travel from one point key to the next.

- Turn on **Animate Points** in the animation bar, move the Playhead past the drawing's first frame and change a path with any path tool. The path gets two point keys: its shape at the drawing's first frame and the new shape at the Playhead. Each later change at another frame adds a key there; a change at a frame with a key replaces it.
- Once a path has keys, every change to it keys, whether Animate Points is on or not. Add Point and Delete Point change every key, so the path keeps the same number of points throughout. Tools that rebuild a path (Smooth, Scissors, Knife, Path Eraser, Join, To Path) take its keys away.
- With Onion skin on, the path's shape at the key before the Playhead shows in red and at the key after in the accent color.
- The button beside Animate Points removes the point keys at the Playhead of the picked paths (or of every path when none is picked).
- In the Timeline, the Vector drawing's row opens into a **Points** row for each animated path, with a mark at each key: a diamond for Linear, a circle for Smooth, a square for Hold. Drag a mark to move the key in time, press Delete to remove it, or right-click it for its easing (Linear, Smooth, Hold) and Delete Point Key.
- **Several point keys at once.** Point keys pick like any other keys in Channels, on the Stage and in Edit Drawing alike:
  - drag a lasso from an empty spot (an empty part of a Points row too) to pick every key it takes;
  - Shift-click picks every key from the last one you clicked to this one, across Points rows and key channels;
  - Ctrl-click (Cmd-click on a Mac) adds a key to the pick or takes it out;
  - click a Points row's name to pick all its keys (Shift adds them).
- Drag any picked key and the whole pick moves, point keys and other keys together, in one Undo step. Hold Alt and drag the first or last picked key to stretch the pick in time. The easing buttons and menus apply to the whole pick: a point key has Linear, Smooth and Hold, so an ease in or out sets Smooth on it. Delete takes out every picked key. **Copy Keys** takes the picked point keys of every path, and the other picked keys with them; **Paste Keys** puts them back on their own paths at the Playhead. The keys of one path go on the path of the picked point key, or on the path at the same place in another picked drawing. A path with another number of points refuses them.
- The Stage, export and Drawing as SVG show the path as it is at that frame.

### The drawing panels

While a Vector drawing is open, its panels dock in a column on the right of the Stage, the same panels FormPath has for colors. Each panel folds on its head (the arrow), and the folds are kept. Drag the column's left edge to make it wider or narrower, and use the panels button beside Done to show or hide the whole column.

- **Properties**: the selection's position, size, fill, stroke, opacity and Quick Actions. Click the Fill or Stroke color for a small window with **Swatches** and **Color** over the panel, or the word Stroke for the stroke options. Escape or a click elsewhere closes it. It works the same with the column hidden, when an icon opens its panel beside it.
- **Color**: the Fill and Stroke chips (click one to make it active), the color model (Grayscale, RGB, HSB, CMYK, Web Safe RGB) with a slider per channel, the hex field, None, black and white, and a spectrum to click or drag. A change colors the selection, or the next thing you draw when nothing is selected.
- **Swatches**: the drawing's swatches and color groups, in a grid or a list. A click paints the active Fill or Stroke with a swatch; the buttons at its foot add the used colors, a new swatch from the active paint (process, global or spot) or a color group, and delete. A global swatch stays linked: editing it repaints everything that uses it, in every drawing of the block. **Create Swatch Info** sets a card for each swatch (or the picked ones) beside the frame, with its name and values.
- **Swatch Libraries**: the books button at the foot of Swatches (or of this panel) opens FormPath's libraries by folder (color themes, skin and earth tones, metals, web, grayscale, gradients, patterns, nature, color books), the ones you saved under **User Defined**, **Other Library...** for an ASE file, and **Save Swatch Library as ASE...** for the drawing's colors. A library opens here, read-only: click a swatch to add it to the drawing's swatches and paint with it, click a group's name to add the group, or the add button for all of it.
- **Brushes**: the drawing's Paintbrush brushes, each shown as a line. A click makes a brush the one in use and puts it on the selection; a double-click opens its options. The buttons at its foot open the Brush Libraries menu, take the brush off the selection, open the brush's options, make a new brush and delete one.
- **Brush Libraries**: the books button at the foot of Brushes (or of this panel) lists FormPath's libraries (Arrows, Borders, Decorative Scatter, Artistic Ink, Bristle Brushes), **My Brushes** and the ones you saved under **User Defined**, **Open Brush Library...** and **Save Brushes...**. A click on a brush adds it to the drawing. **Delete Brush** takes one out of a library of your own.
- **Pattern Options**: select artwork and press **Make Pattern** (or double-click a pattern swatch) to edit a pattern in place: its name, tile type (grid, brick, hex), size, spacing, overlap and copies; **Done** puts it in Swatches, **Save a Copy** adds another, **Cancel** leaves it as it was.
- **Gradient**: Linear, Radial or Freeform, the angle and aspect, the stop bar (click to add a stop, drag to move one, drag it off to remove it), the stop's color, location and opacity, Reverse, and Classic or Perceptual blending. The rail's gradient button (.) or the preview here puts a gradient on the active Fill or Stroke; the Gradient tool (G) then drags its direction on the Stage.
- **Linked Palette**: palettes from the shared library. **Palette from Selection** makes a palette of the selection's colors, linked, so changing an entry recolors everything linked to it.
- **Style Palette**: the drawing's custom styles (brushes, stamps, tiles) as thumbnails, as 0.90.0's Palette showed them. A click on a kind under **New Style** makes a style and gives it to the selection: a stamp goes along the line of a brush stroke or a stroked path, and over the fill of a shape with no line. **Selected Object Styles** at the top shows the styles on the objects you select, one for the stroke and one for the fill, or a single one when both use the same. Pick a style and **Apply to Stroke** and **Apply to Fill** light up where the selection has it: click an unlit one to put the style there, a lit one to take it off. A selected group counts as the objects inside it. **Select Objects with This Style** selects everything in the drawing that uses the picked style and says how many there are; a click on a style shows its settings, and editing them repaints everything that uses it. The Vector Brush's Brush Style draws with these styles too. **Keep in My Styles** keeps the picked style for your other drawings and movies, and **My Styles** lists the ones this drawing does not have yet; a click brings one in.
- **Brush Strokes**: for the selected brush strokes, Smoothing with **Smooth Lines**, **Thicker** (a quarter wider), **Thinner** (a fifth narrower), **Weld**, **Split**, **Convert to Path**, and **Convert to Stroke** for selected paths.
- **Objects**: the drawing's object layers and what is on them, with each one's eye and lock, as FormPath's Layers panel. Click a layer to make it the one new things go on; drag rows to restack or move them; the buttons at its foot locate the selection, make a clipping mask, a new sublayer or layer, and delete. Right-click a row for FormPath's layer menu: Undo and Redo (the movie's own), Cut, Copy and Paste, Group and Ungroup, Transform, Arrange and Select, clipping masks, compound paths, Outline Stroke, Expand Appearance, Collect in New Layer and Delete. The same menu opens on a right-click on the Studio's canvas, and its keys work there: Ctrl+G and Shift+Ctrl+G group and ungroup, Ctrl+7 makes a clipping mask of the selection and Alt+Ctrl+7 releases it, Ctrl+8 makes a compound path, and Ctrl+] and Ctrl+[ with Shift arrange. The clipping mask button at the foot clips the active layer, a sublayer included, the same way. Clipping works as in Rive: the bottom object clips the ones above it, which show between its fill and its stroke, and it keeps its own paint, so Release gives every object back as it was. A clip group from 0.94.0 or earlier keeps the old look, with the top object as the clip.

### Style kinds

The custom styles of the Style Palette are these kinds; a style's settings show in the panel when it is picked.

- **Color**: a plain color.
- **Generated fills**: **Linear gradient**, **Radial gradient**, **Checker**, **Stripes**, **Dots** and **Noise**. The patterns have a Second color and a Scale, and their own settings: an Angle, the Thickness of stripes, the Dot size of dots, the Amount and Seed of noise.
- **Vector brushes** change the shape of a brush line: **Tapered**, **Rough** (Roughness, Grain and Seed), **Dashed** (Dash and Gap), **Zigzag** and **Wavy**, and **Calligraphic** (Nib angle and Thinnest, so the line is thin or wide by its direction, like a flat nib).
- **Custom styles** stamp shapes along a line, as Moho's Stroke Brushes do: **Dots along**, **Stars**, **Hearts**, **Leaves**, **Diamonds**, **Flowers**, **Drops**, **Mixed shapes** (all of them, one per stamp at random) and **Selection stamp**, which stamps a copy of what was selected (**Stamp from Selection** takes it again). Their settings:
  - **Stamp size**, **Size variation** and **Variation scale** (how far along the line the size swells and shrinks), **Spacing**, **Follow the line** and **Scatter**.
  - **Angle jitter** (each stamp turned at random) and **Angle drift** (the turn wanders along the line).
  - **Hue drift** and **Brightness drift** (each stamp's color moves from the line's), and **Pressure sets opacity**.
  - **Merge overlaps**: on, see-through stamps blend into one shape; off, each darkens where it crosses another.
  - **One shape per stamp** and **Random order**, for a stamp of several shapes.
  - **Line boil** and **Boil every (frames)**: the stamps move every few frames, as a hand-drawn line boils. Without it a stamp stays put from frame to frame. The boil plays in the open Vector Studio too, and a change to the Style Palette shows while the movie plays.
- **Boil Start** and **Boil Stop**, under Line boil in this panel and beside **Done** in the animation bar, time the boil on the Timeline, each object on its own, as points are animated. They act on the selected objects; with nothing selected, on the whole drawing. The one that is lit is the key at the Playhead.
  - **Boil Start** sets a key at the Playhead that keeps the whole Style Palette as it is now, every setting of every style, and which styles the object uses. The object boils with that look until its next key. Its styles with **Line boil** ticked boil; when none is ticked, all of them with stamps do.
  - **Boil Stop** sets a key where the boil stops. The look stays, still. Before a first Start the object is still; before a first Stop it boils if its style has Line boil ticked, as an object with no keys does.
  - Change the palette, move the Playhead and press Boil Start again for a different boil from there. Pressing it on a Start key replaces the look that key keeps.
  - Each object you key has one channel with its name, such as **Mouth · Line boil**; name objects in the Objects panel. Keys for the whole drawing sit on a channel named **Line boil**. An object follows whichever key came last, its own, its group's or the whole drawing's, so a Stop with nothing selected stops everything until an object is started again. A copied drawing goes on with its objects' keys. A filled square is a Start, a hollow one a Stop. Keys move, copy, paste and delete like any others, and a Start takes its look along.
  - With the Playhead on a keyed stretch the canvas shows what the key keeps. While you change the palette it shows the palette you are editing; the change is kept for the Timeline when you press Boil Start.

What each item takes: a brush line takes every kind (a fill kind paints its body, a brush reshapes it, a custom style stamps along it). A fill takes the fill kinds, and a custom style covers it with stamps in its color (**Apply to Fill**); with a brush style it paints the style's plain color. A path's line takes a color or a gradient, and a brush or stamp style draws it as an even brush line along the path; a path's fill takes every fill kind. Styles look the same on the Stage, in PNG and video exports and in Drawing as SVG.

### Gradient points

- **Stops.** The Gradient panel's stop bar: click it to add a stop with the color the gradient has there, drag a stop to move it, drag it off the bar or press the delete button to take it out; two always stay. Double-click a stop, or click its color chip, for the Color Picker.
- **On the Stage.** With the Gradient tool (G) and an item selected that is painted with a gradient, its annotator shows: drag along the item to set the gradient's direction and length, and drag its stops on the Stage as on the bar. A Freeform gradient takes points: click inside the item to add one, drag it to move it, drag the square on its ring to spread it.

### The color picker

Every color swatch in FormMorpheus opens the same color picker (text, shapes, the Character Builder, effects, subtitles, the Board and so on). It is part of the app, so Linux no longer opens the desktop's own color dialog. The Vector Studio's Fill and Stroke, and its Color, Swatches and Gradient panels, use FormPath's Color Picker instead, so colors work there exactly as in FormPath.

- **Wheel**, **Field** and **Sliders** at the top switch the view. Wheel is a hue ring around a triangle of saturation and brightness. Field is a square and a strip: choose which of H, S, B, R, G, B, L, a or b the strip runs along, and the square shows the other two. Sliders has four sets: **HSB**, **RGB**, **Lab** and **Gray**, each with a number field.
- **Alpha** (where the color can be see-through), the **Hex** field, and the old and new colors side by side: click the old one to go back to it.
- **The eyedropper** picks a color from the screen where the system allows it, or else from the pictures in the window: press on the Stage (or another picture) and drag for a live preview.
- **Recent colors** keeps the colors you chose. **Saved colors** starts with 22; the plus saves the current color (up to 64), and a right-click or a long press removes one.
- A drag shows the color live and is one Undo step. Escape puts back the color the picker opened with; a press outside it, or the close button, keeps the new one. Drag the picker by its header to move it. Its view, sliders and colors are kept for next time.

## Symbols

A symbol is a piece of animation you make once and place as often as you like. Each placed copy is an instance; change the symbol inside any instance and every instance changes with it.

- **Convert to Symbol** (F8, in the Content menu or a block's right-click menu) makes the picked blocks a symbol, and they become its first instance. Give it a name and a type.
  - A **Graphic** follows the time of the movie it is placed in. Its Play can be Loop, Play Once (it holds its last frame) or Single Frame; First frame sets where it starts.
  - A **Movie Clip** runs its own frames over and over, whatever the movie around it does.
  - A **Button** has Up, Over, Down and Hit frames. It is offered when Preferences > General > Symbols > Button symbols is on. The HTML page makes it answer the pointer; elsewhere it shows its Up frame.
    - In Properties, **Shows** picks the frame an instance shows while you work. To draw the Over frame, choose Over, then Edit Symbol in Place and draw (F6 first starts a drawing of its own for that frame).
    - **On click** sets what a click does in the HTML page: play or pause, go to a marker and play from there, or open a web address in a new tab.
    - **Hit** is the area that answers the pointer; when it is empty, the Up frame is used.
- **Placing it again.** The Library in Frames lists the movie's symbols with a picture of each. Drag a symbol onto the Stage to place an instance where you drop it, or double-click it to place one at the Playhead.
- **Edit Symbol in Place** (Properties, or the Content menu) opens an instance to work inside it.
  - In Frames, the frame grid shows the symbol's own layers and a Movie button to come back out.
  - In Dream, the Timeline opens it.
  - Double-click a Vector drawing in it to draw. What you change appears in every instance.
- **Break Apart** (Shift+Ctrl+B) turns an instance into a plain group that no longer follows its symbol.
- **Add Frame Label** names a frame of the symbol's own timeline; Properties lists an instance's labels.
- Right-click a symbol in the Library to place, rename, duplicate or delete it, or to change its type. A symbol still in use cannot be deleted. Content > Delete Unused Symbols removes every symbol without an instance.
- **Sharing symbols.**
  - File > Symbol as File saves a symbol as a .fmsym file, with the symbols it places and the pictures they use.
  - File > Symbols from File adds the symbols of a .fmsym file to another movie's Library.

## Board

Board is the third interface (the switch in the title bar, View > Interface, or Ctrl+Alt+3), on the desktop and on the iPad. It is for planning a movie before animating it: a row of story panels, each with a sketch, a note, the dialogue and a length.

- **Add Panel** adds a two-second panel after the picked one. Click a panel to pick it; its sketch pad, Length (seconds), Note and Dialogue open on the right.
- **Sketching.** Draw on the pad with the pen; pen pressure sets the line's width. Choose the color and Size; Undo Stroke takes back the last line or shape and Clear Sketch empties the pad. The Eraser takes out every line and shape it touches (one Undo brings back the whole erase).
- **Smoothing.** The pen has the Vector Brush's steadying: **Smooth** eases the line after the pen (the Smooth slider sets how far it trails), **Rope** keeps the line still until the pen is a rope length away, and **Off** follows the pen exactly.
- **Shapes.** **Line**, **Rectangle**, **Ellipse**, **Polygon** and **Star** sit in the tool strip after the eraser. Drag to draw one: Shift makes a square, a circle or an upright shape, or a line in 45 degree steps, and Alt draws from the centre. Set the polygon's Sides and the star's Points beside the pad. A shape is an outline in the pen's color and Size, and Make Scenes carries it into the Vector drawing as a path you can edit point by point.
- The tool, the color, each tool's size, the smoothing, the sides and the points are kept for next time.
- **Duplicate Panel** (Ctrl+D, Cmd+D on a Mac, the panel's right-click menu, or Movie · Duplicate Panel) copies the picked panels, each right after itself, with its sketch, picture, sound and camera directions; the copies become the pick. Ctrl-click (Cmd-click) a panel to add it to the pick or take it out, and Shift-click to pick a run of panels. A panel's right-click menu also has Add Panel, Drawing Layout, Use as Reference, Open Scene and Delete Panel, which deletes every picked panel in one step; so does the Delete key.
- **Drawing Layout.** Double-click a panel (or press Drawing Layout above the pad) to draw on it large, over the whole board, with the same tools beside it. Back to Board, or Escape, returns.
- **Camera directions.** With the camera tool, choose Pan, Zoom In, Zoom Out, Truck, Shake or Frame and drag on the pad: a move is drawn as a labelled arrow, a shake as a zigzag and a frame as a dashed box. They show on the board, in the animatic and on the contact sheet, never in the sketch or the scenes. Undo Direction and Clear Directions take them back.
- **Pictures.** Import Picture puts a picture under the panel's sketch, fitted inside it. Import Pictures in the bar makes a new panel of each picture you pick. You can also drop pictures on the board: on a panel, the first goes under its sketch and the rest become new panels after it.
- **Sound.** Attach Sound gives a panel a sound or music file, heard from the panel's start for as long as it lasts; set where it starts in the file and its volume. Board Sound in the bar plays one file under the whole board. A sound dropped on a panel attaches to it.
- **Board timeline.** Under the panels, each panel is a clip as wide as its length. Drag a clip to move the panel, drag its right edge to change its length (Shift goes in whole seconds), and click the mark at its start to go into it by a cut, a dissolve (D) or a wipe (W). Into this panel on the right sets the same.
- **Order.** The arrows on a panel move it earlier or later; the bin deletes it. The bar shows how many panels there are and how long they run.
- **Play Animatic** plays the board over it: each panel for its length, with its picture, its camera directions, its dissolve or wipe, its sound and the board sound, with the note and dialogue underneath. Space pauses, Escape closes.
- **Make Scenes** lays the board out on the timeline:
  - each panel becomes a scene, named after the first line of its note, and is linked to it (the link icon on the card; Scene on the right opens it);
  - its sketch becomes a Vector drawing on a Board track, as long as the panel, with its dissolve or wipe;
  - its picture goes on a Board Pictures track under it, its sound on a Board Sounds track, and the board sound on a Board Music track;
  - the movie grows to hold them all.
  Played or exported, that is the animatic. Making scenes again updates the linked scenes in place, removes the ones made for panels since deleted, keeps every other scene, and replaces the Board tracks.
- **Use as Reference** shows the picked panel faintly under the Stage while you draw, at the Opacity you set, only in its scene once Make Scenes has linked it. It is a drawing aid: it is never exported. Press it again to stop.
- **Contact Sheet** saves every panel as one picture, three across, with its picture and camera directions, its number, length, starting frame, note and dialogue.

## HTML page

File > HTML Page saves the movie as one web page that plays by itself in any browser, with nothing else to upload: every frame is inside the file, up to 1280 pixels wide.

- The page plays at the movie's frame rate and loops unless the movie plays once. A button in the corner plays and pauses it.
- **Button symbols** placed on the movie's own tracks answer the pointer:
  - Over shows while the pointer is on the button's Hit area, and Down while it is pressed.
  - A click runs the button's On click.
  - A button is drawn as at the first frame of its block, without the camera.
  - A button inside another symbol stays a picture.
- The bigger and longer the movie, the bigger the file: a ten-second movie at 24 fps is a few megabytes.

## Movies and .fmo files

A movie is saved as a single `.fmo` file. It holds every track, drawing, picture and sound, and the full undo history, so you can undo after reopening.

- **Save** (Ctrl+S) writes to the movie library. **Save As** (Shift+Ctrl+S) saves a copy under a new name.
- **Open** (Ctrl+O) shows your movies. **Open Movie File** (Shift+Ctrl+O) opens a `.fmo` from anywhere.
- **Open Recent** in the File menu lists your latest movies.
- **Share Movie File** hands out a `.fmo`: a download on a computer, the save sheet on Android and the iPad. With history, it keeps the undo steps too.
- **Autosave** can write the open movie every 10 seconds to 5 minutes (Preferences · General).
- **Movie settings** (Ctrl+J): size up to 3840 pixels a side, frame rate presets from 12 to 120 and custom, duration by timecode, transparent background, and playback as loop, ping pong or one shot. Nothing in it is cut off at the right edge, and long labels wrap. Menus are never taller than the window: a long menu scrolls inside itself and uses compact rows.

Where the library lives is shown in Preferences · General. The `FORMMORPHEUS_LIBRARY_DIR` variable moves it.

## Compose

In Compose you build the structure of the movie.

- **Select** a block by clicking it. Shift, Ctrl or Cmd adds to the selection. Multi-select (Shift+M) turns every click into an add. Drag in an empty area to box select. Ctrl+A selects all.
- **Move** a block in time by dragging it along its track, or to another track.
- **Trim** by dragging either edge. Hold Alt for **Free Trim**, which ripples the neighbours.
- **Split** at the Playhead with Ctrl+B.
- **Duplicate** (Ctrl+D) copies every picked block; copies from one track share a new track above it. **Duplicate After** (Alt+Ctrl+D) puts the copy behind the block, and **Fill Duration** stretches a block to the next one.
- **Group** (Ctrl+G) and **Ungroup** (Shift+Ctrl+G). Blocks that all hang on the same block or bone hang there as a group, too. Ungroup gives the blocks the group's place, turn, size, opacity and volume and what it hangs on, so nothing moves on the Stage. What they cannot take over, such as the group's own keys, effects or mask, is gone: a notice says so, and Undo brings the group back.
- **Copy, Cut, Paste** with Ctrl+C, Ctrl+X, Ctrl+V, or from a block's right-click menu. Paste is at the Playhead on the active track. Blocks copied from several tracks keep their tracks and their distances; where there is no room, they go on a new track above. Keys have a clipboard of their own: see Copying keys, under Keyframes and easing.
- **Hide** the picked blocks with H, or one block with an Alt-click on its checkbox. A hidden block is neither seen nor heard, on the Stage and in what you export. To keep the sound of a video whose picture you do not want, set its opacity to 0 instead.
- **Delete** with Delete or Backspace. A Preferences option asks first.
- **Inside a group**, with one part picked, all of these act on that part and stay in its group. On a locked track the menus dim Cut, Paste and Delete, and their keys say that the track is locked.
- **Right-click** a block for its options: cut, copy, paste, duplicate, opacity, volume, rename, highlight color, blend mode, mask, invert, reverse keyframes, convert to Flipbook, group, and at the foot, always in view, track options and delete.
- **Foreground and background.** Each block is drawn on its track, and the order of the tracks is the stacking order: the track at the top of the Timeline is in front, and the track at the bottom is at the back. To put something in front of another, move its track above the other's with Move up or down in the track options, or right-click the content and choose **Arrange**: Bring to Front, Bring Forward, Send Backward or Send to Back moves it forward or back, by moving its track in the stack.
- **Right-click** a track name, or an empty part of a track, for track options: **Paste at Playhead**, which puts copied blocks on that track, then rename, cut, copy, duplicate and paste the whole track, show all, hide all, remove an empty section, **Depth**, lock and sound, add track above, move up or down, delete. Under the last track the menu has Paste at Playhead, Show all, Hide all and Add track.
- **Right-click** content on the Stage for the same menu as its block. A right-click on empty Stage opens the Stage's own menu, which has **Paste** too. A block's menu has Duplicate and Delete, and an **Arrange** group: **Bring to Front**, **Bring Forward**, **Send Backward** and **Send to Back**. They move the content's track in the stack, since the track higher up is drawn in front, and each is one undo step. On a character the menu also has **Apply Action...** (see Actions).

On the Stage, the selection box hugs what is drawn: a character's box is the character, a drawing's box is its ink, and a vector drawing's box is its lines, fills and paths (the shapes drawn with the vector editor's own tools included), not the whole movie frame. A blank vector drawing keeps the frame-sized box, so it can still be found. A click picks the content under the pointer, and a click on empty Stage selects nothing, even inside where an old big box was. A vector drawing is picked only where it draws, so a click in an empty part of its box picks what lies under it. A drag that starts on the selected content moves it and never selects something else; a plain click there picks what is on top. Drag a selected block to move it, drag a corner handle to scale, and drag the rotate handle to turn it. In Compose the corner and rotate handles work about the box's centre. A corner handle scales each way on its own, so you can squash and stretch; hold Shift to keep the proportions. A side node stretches the content one way, groups and drawings included; hold Shift to scale it whole from that side. Hold Ctrl (Cmd on a Mac) and drag a side node to skew: the top and bottom nodes slant it sideways (Skew X), the left and right nodes up and down (Skew Y), and Shift steps the slant by 15 degrees. The node you drag stays under the pointer: in Compose the slant is about the box's centre, in Keyframe and Perform about the anchor. While you drag, the readout beside the pointer shows the size, the turn and the skew. In Keyframe and Perform these write Move keys at the Playhead, so a squash or a slant can be animated. Shift snaps rotation to 15 degrees. Moves snap to the centre and quarter lines.

**Several blocks at once** have one box around all of them, with the same handles. Drag one of the blocks to move them all, a corner to scale them freely (Shift keeps the proportions), a side to stretch them, a side with Ctrl held to skew them (Cmd on a Mac), and the round handle above to turn them. They change together as one picture, about the middle of the box, and a stretch keeps the other side in place. In Compose no keys are set. In Keyframe every selected block gets a Move key at the Playhead, and in Perform each of them records its own keys. A block that follows another selected one goes along with it, and one on a locked layer stays where it is. Between two keys each block goes straight from one place to the next, so for a wide turn set a key halfway, or make the blocks a group and turn that.

**Freehand Selection** (Edit menu, or a right-click on empty Stage) selects with a loop. While it is ticked, drag from an empty part of the Stage round the objects you want: on release, every object at the Playhead that lies wholly inside the loop is selected. Shift adds to the selection, and Escape while you draw leaves it as it was. A loop round nothing deselects. Hidden and locked layers are never taken, and a drag that starts on an unlocked object still moves that object, so lock a background that fills the frame first. The choice is kept. The Vector Studio has a Freehand choice of its own, for what is inside a drawing (see Vector drawings).

**Content options**: opacity, 26 blend modes (and passthrough for groups), clipping, alpha and luminance masks with invert, and highlight colors for finding blocks.

**Undo** (Ctrl+Z) and **Redo** (Shift+Ctrl+Z or Ctrl+Y) step through your edits. A drag counts as one step. The depth is set in Preferences · Timeline, from 10 to unlimited. In the Raster Studio they take brush strokes and what you did on the frame strip or the Timeline in the order you did it, back to where you opened the studio. When the step was painted on another frame, that frame opens.

### Transitions

A transition mixes one block into the next where two blocks touch on one track: the first block must end on the frame where the second begins. It is centred on that cut, with half of its length before the cut and half after. In the half before the cut, the first block keeps playing while the second waits on its first frame. In the half after the cut, the second block plays while the first holds its last frame.

- **Add one:** select the second block, right-click it, and choose **Time**, then **Transition**. The row is greyed out unless the block follows another block that touches it. Choose **None** to remove it.
- **The four kinds:**
  - **Crossfade** blends the first block into the second.
  - **Dip to Color** fades the first block to a color and then from that color into the second. The **Color** field in the same menu sets the color; the default is black.
  - **Wipe** uncovers the second block over the first from one side.
  - **Push** slides the second block in from one side while it pushes the first block out the other way.
- **Direction** (Wipe and Push only): **From left** (the default), **From right**, **From top** or **From bottom** is the side the second block comes from.
- **Length:** the **Frames** field in the Transition menu sets it. The shortest is 2 frames; a new transition is half a second long at the movie's frame rate. On the Timeline a band marks the transition over the cut, with a handle at its right end: drag it to change the length. Dragging cannot make it longer than twice the shorter of the two blocks. The Frames field takes any whole number of 2 or more.
- **Inside a group:** the commands **Group Transition: Crossfade**, **Group Transition: Dip to Color**, **Group Transition: Wipe**, **Group Transition: Push** and **Group Transition: None** act on the cut nearest the Playhead between two touching blocks inside the selected group. The Camera tab of the Build panel has the same five as tiles (see Camera).

## Scenes on the Timeline

![The scene strip above the Timeline with three scene cards named Hello, Talk and Goodbye, each with a small picture, its name and its length.](img/scene-strip.webp)

A movie is one timeline with one set of tracks. **Scenes** cut that timeline into named stretches, so you can find, loop, copy and reorder them. They are shown as a **scene strip**, a row of cards above the Timeline. A scene runs from its start to the start of the next one, and the last runs to the end of the movie.

- **Make a cut.** Put the Playhead where a new scene starts and press **New Scene at Playhead** in the strip (or Movie · Scenes). In a movie with no scenes, the first press makes Scene 1 from the start and a second scene at the Playhead. The new card opens for a name; type it and press Enter. A scene cannot start on a frame where another one starts.
- **A card** shows a small picture of the scene's first frame, its name and its length. Click it to put the Playhead at the scene's start. Double-click it to rename it. The round plus after the last card makes another cut at the Playhead.
- **The card's menu** (the three dots, or a right-click on the card):
  - **Go to Scene** (the command is named Go to Scene Start) and **Rename Scene**.
  - **Focus on Scene** makes the Timeline show just that stretch and sets the loop range to it, so playback loops inside the scene. Choose it again, shown ticked, to **Show Whole Movie**.
  - **Duplicate Scene** puts a copy of the scene, with copies of everything in it, right after it.
  - **Move Scene Earlier** and **Move Scene Later** swap the scene with its neighbour.
  - **Add Empty Scene After** adds 3 seconds of nothing after the scene; what follows moves later.
  - **Delete Cut, Keep Content** takes away the cut at the scene's start, so the scene joins the one before it. The first scene has no cut before it.
  - **Delete Scene and Content** removes the scene and everything in it; what follows moves up. The only scene cannot be deleted. The Delete key on a card deletes nothing and points to this menu.
- **What travels with a scene.** Content, keyframes, camera keys, markers, subtitles and scene effects move, copy and delete with the scene they are in. Content that crosses a cut is split at the cut first when the scene is moved, duplicated or deleted.
- **Commands.** Movie · Scenes holds New Scene at Playhead, Previous Scene, Next Scene and the card's actions for the scene at the Playhead.
- **Limits.** You cannot drag a card to reorder: use Move Scene Earlier and Move Scene Later. A movie keeps one set of tracks for the whole movie, so a scene has no tracks of its own. The scenes are saved in the `.fmo`.

## Draw and Paint

Add a **Drawing** and open it to enter the canvas: double-click it on the Stage or its block on the Timeline, choose **Edit Drawing** (**Edit Flipbook** for a Flipbook) from its layer's right-click menu, use the Edit pill that appears on the Timeline, or press **Raster** in the title bar. One inside a group opens the same ways. Press Enter or Escape to finish and return to the Stage.

Two words in the bar set what is round the picture. **Timeline** keeps the Timeline, the Layers panel and Properties in view and in use, or gives the canvas the whole window; drag the line between them for more room. With the Timeline there, moving the Playhead goes to the Flipbook frame under it, and Play plays the movie on the Stage with what you painted, then comes back. **Movie** shows the rest of the movie under and over the picture, at the Playhead. A picture inside a group opens too.

### Brushes

The brush library holds several hundred brushes in libraries of sets (sketching, inking, painting, airbrushing, charcoals, textures, water and more), plus Recent and any libraries you import. Three tools use them:

- **Paint** (B), **Smudge** (S) and **Erase** (E). Click an active tool again to open the brush panel.
- The side bar has two sliders, brush **size** and **opacity**. `[` and `]` change the size.
- Each slider has four small markers, the remembered values of that brush. Tap a marker to recall its value. Press and hold it (or Shift or Alt click) to store the current value there.
- Pen pressure, tilt and streamline smoothing shape the stroke.

### QuickShape

Draw a line, an arc, a circle, a box, a triangle or another shape with corners, and hold still at the end without lifting: it snaps to a clean one. Keep holding to drag it larger, smaller or round its center, and hold Shift for a regular one. After you lift, **Edit Shape** in the notice turns it into another shape.

- It works with every brush and with the eraser. Ink and watercolor pool where the brush rests, so they take a moment longer, just under a second.
- It is on for the pen. To use it with the mouse, press **Settings** in the bar, then **Prefs**, and set **QuickShape (hold to snap)** to **Pen and mouse**.
- Shift and a click draws a straight line from where the last stroke ended.

### Panels that float

The Color, Brushes and Drawing Layers panels close when you go back to the picture. To keep one open while you paint, drag it off by the **grip** at its top. It then floats where you put it, in a Drawing and in a Flipbook, and stays there from frame to frame.

- Drag the lower edge of Brushes or Drawing Layers to make it higher or lower.
- Floating Brushes show the brushes of the tool in hand: pick Erase, and they show the eraser's.
- The cross closes a floating panel, and so does its own button in the bar. **Double-click** the grip to put it back under its button.

### Layers

Press L for the layers panel. Each Drawing has its own layers with:

- a blend mode and opacity
- **clipping** to the layer below
- **alpha lock** to paint only where there is paint
- rename, duplicate, merge down, clear and delete
- **groups**: the New Group button at the top of the panel makes one, and a layer's menu has Group. A group has its own blend mode and opacity.
- **masks**: a layer's menu has Add Mask. Tap the mask thumbnail to paint on it, and open its menu for Mask Enabled, Invert Mask, Apply Mask and Delete Mask.

### Color

Click the color swatch for the color panel: a disc, classic squares, harmony, value sliders and palettes. Drag the swatch onto the canvas to fill a shape or an enclosed area.

- **Threshold**: after the drop, keep the pointer down and drag sideways. A bubble shows the threshold, and the fill follows it. Lift to keep the fill as one undo step.
- **Continue fill**: later taps fill with the same color until you pick another tool.
- **Eyedropper loupe**: hold Alt (or touch and hold) over the canvas for a round magnifier that shows the color under it. Release to pick.

### Colors under the lines

A fill can stop at the lines of another layer, so the lines and the colors stay apart.

1. Right-click the layer with the lines (or click it once more when it is picked) and choose **Add Reference Fill Layer**. It adds an empty layer named Fill below the lines and opens it.
2. Fill with the Fill tool (G), or drag the color swatch onto the picture. The color goes on the Fill layer and runs on beneath the lines up to their middle, so no gap shows beside a line.
3. Fill the same place again to change its color.

The layer that fills go by has a small bucket in the panel. Choose **Reference for Fills** in a layer's menu to make it that layer or to stop, also for lines you have already colored under. A group can be the reference too, for lines on several layers. A drawing has one reference at a time, and it counts when it is hidden or faint as well. On the reference layer itself a fill works as usual.

In a Flipbook a whole track can do this for every frame: see **Reference fill track** below.

### Select

The bottom capsule switches between Paint, Select, Transform and Filters. Select has four ways to pick: **Automatic** (by color area), **Freehand**, **Rectangle** and **Ellipse**. Add to or subtract from a selection, invert it, clear it (Ctrl+D), fill it, clear its pixels, or copy it to a new layer.

### Transform

Move, scale and turn the selection or the layer. The modes are **Freeform**, **Uniform**, **Distort** and **Warp**. Choose Nearest, Bilinear or Bicubic for the resampling. Enter applies. Escape cancels.

- The arrow keys **nudge** by 1 pixel, and Shift+arrow by 10.
- Warp has a mesh from 4 x 4 up to 8 x 8. Tap the Mesh row to change the size; each node also has bending handles to shape the curve through it.

### Filters

Adjustment filters with live preview and a slider for each value: Hue, Saturation, Brightness, Gaussian Blur, Sharpen, Noise and Lens Blur. They apply to the layer or the selection.

### Zoom and pan

Use the wheel to pan, Ctrl+wheel to zoom, hold Space to drag the canvas, and press 0 to fit. With two fingers you can pan, zoom and turn the canvas at once; a quick pinch in fits it to the screen. Shift+drag with the Space hand turns the canvas, and R sets it upright again.

## Flipbooks and onion skins

A **Flipbook** is frame by frame animation inside one block on the Timeline. It has one or more tracks, each a row of frames that play in order and loop. In the Sequencer its block shows a picture for each drawing; zoomed out, where a drawing has too little room, it shows every so many drawings whole.

- Open a Flipbook to draw. The **frame strip** floats over the canvas and follows the Playhead, inside a held frame too.
- The **Playhead** on the strip has a handle with the frame's number. Drag it to scrub the frames in view: they stay in their places while it moves over them, one movie frame at a time, inside held frames too. Click a number on the ruler to put it there; drag the ruler to move the frames along. **Drag to scrub**, the wheel in the bar, is there for long ways.
- Beside Previous and Next drawing are **Add frame**, **Split Content with Drawing** and **Split Content without Drawing**. **Add track** is at the right.
- **Split Content** cuts a held frame in two at the Playhead and opens the later part. **With Drawing** leaves the drawing in both parts, so you can change it from there on; **without Drawing** makes the later part empty. With the Playhead at the start of the hold, the cut is after its first movie frame. Both are also in the menu of a held frame, where they cut at the place you right-click.
- On a frame that holds for several movie frames, **Add frame** ends the hold at the Playhead and adds there. **Press and hold** Add frame (or Alt-click it) to jump to the end of the hold and add the new frame after it.
- **Auto Drawing** adds a frame when you paint. With Content > Auto Drawing on **Empty and Held Frames**, a stroke in the middle of a held frame ends that frame at the Playhead and goes on a new empty one, which takes the rest of the hold. After the last frame, with one track, the block grows to the Playhead (also with **Empty Frames**). A held frame with nothing on it is painted as it is. Undoing the frame's last stroke takes the frame away again. Only the brush adds a frame: Smudge, Erase and fills work on the frame that shows.
- **Paste** fills the next free (blank) frame of the track, or goes on the end of the track; later frames do not move. Use Duplicate to insert a copy right after a frame.
- Drag frames into the gap between two tracks, or above the first or below the last, to make a new track; the gap is about 14 px tall and shows a drop line.
- Select a frame to draw on it. A click in the middle of a held frame puts the Playhead there, and the next strokes still go on that frame. Use the arrow keys or `,` and `.` to step. On a touch screen or with a pen, dragging the strip left moves forward in time, and a flick keeps going and settles on a frame.
- Right-click a frame or track: copy, cut, paste, duplicate, insert, clear, delete, rename, hide, move up or down.
- **Duplicate without Drawings**, in a track's menu, puts an empty track above it with the same number of frames, each as long as the one it was made from, and opens it.
- **Reference fill track**: choose **Add Reference Fill Track** in the menu of the track with your lines. It adds an empty track below with the same frames, and fills on it stop at the lines above. Step to the next frame and fill again; the Fill tool stays on. A small bucket marks the track that fills go by, and **Reference for Fills** in a track's menu sets or ends it, for tracks you have already. If the open frame has a reference layer of its own, fills go by that one.
- A frame can **hold** for several movie frames, so you animate on twos or threes.
- **Onion skins** show the frames around the current one, tinted for before and after. Their settings are on the **Onions** tab of the Draw and Paint settings panel. **Blend primary frame** lets the skins blend over the frame you draw on.
- **Row masks**: right-click a row for No mask, Alpha mask, Luminance mask and Invert mask. A masking row cuts the row below it and is not drawn itself.
- Scrubbing the frame strip follows **Scrub speed** in Preferences · Timeline.
- The **Mini preview** button on the strip opens a small floating window that loops the Flipbook while you draw. Drag it where you like; it keeps its place and whether it was open.
- In Movie settings, **Loop only the visible region** makes playback loop just the part of the Timeline you see. The sound restarts at the start of that region.
- **Convert to Flipbook** turns a set of drawings on tracks into one. **Convert Flipbook to tracks** goes the other way.
- Play inside the Flipbook with the strip's play button to see just the loop. The movie's sound plays along, also with the Timeline switched off. To see the loop without it, mute the sound's track.

![A Flipbook of a small ghost open in the Raster Studio. The Lines track has a bucket mark, and the Lines Fill track below it holds the colors. The Brushes and Drawing Layers panels float over the picture, and the strip's Playhead is on frame 5.](img/flipbook-fills.webp)

## Keyframes and easing

Switch to Keyframe mode (Ctrl+3). Move or scale a block at a chosen Playhead frame and a **key** is written. Each kind of change sits on its own **lane** under the block.

- **Move** and **Scale** keys come from the Stage.
- **Live filters** are keyed from the block's card: Opacity, Gaussian Blur, Sharpen, Noise, Hue Saturation Brightness, and Lens Blur.
- **Volume** (Level) keys change a sound over time.
- **Easing** of the span that leaves a key: Linear, Ease in, Ease out, Ease in and out, or Hold.
- Expand a lane to see its channels as separate rows.
- **Reverse keyframes**, from the block's menu or a lane's, plays the keys backward.
- **K** sets a key at the Playhead on the picked block, or on the part picked inside a group; Shift+K and Alt+K go to its next and previous key.

### Copying keys

Keys and blocks are copied apart. **Copy Keys**, **Cut Keys** and **Paste Keys** are for keys; **Copy**, **Cut** and **Paste** are for blocks. Copy Keys and Paste Keys are on the right-click menus of keys, key lanes, blocks and layers, in groups too; Cut Keys is on those of keys and key lanes.

1. Pick keys in Channels or the Sequencer, on as many blocks, layers and groups as you like: Ctrl-click, Shift-click or a lasso. To take a whole character, pick its group with no key picked; Copy Keys then takes every key on it and inside it.
2. Choose **Copy Keys**, or press Ctrl+C. A note says how many keys were copied, and from how many blocks.
3. Move the Playhead and choose **Paste Keys**, or press Ctrl+V. The first key lands at the Playhead and the others keep their distance from it.

Where pasted keys go:

- The keys of **one block** go on the block you pick, on lanes of their own kind. If you pick nothing else, they go back on their own block.
- The keys of **several blocks** go back on their own blocks. Where a block does not play at that time, the block of its layer that does takes them.
- To give them to **another character**, pick its group first: each part takes the keys of the part with the same name. With as many other blocks picked as were copied, they go on those in order from the top.
- Keys that find no block at that time, or only a locked layer, are left out, and a note names them.

With keys picked, Ctrl+C, Ctrl+X and Delete act on the keys; click a block, the Stage or a layer and they act on the block again. Ctrl+V pastes what you copied last, keys or blocks, and the Edit menu says which: Paste Keys or Paste. The pasted keys stay picked, so you can drag them at once. One Undo takes a paste back, on however many blocks.

### Loops

A loop plays the keys before a key again and again, until the next key or the end of the block. You make one step, one turn or one wave, and the loop does the rest. Change a key and every pass changes with it.

1. Right-click the last key of the motion, in any Timeline view, and open **Loop**. Right-click beside the keys and the loop goes on the lane's last key.
2. Pick the kind:
   - **Loop: Repeat** starts from the first frame again each time. Use it for a blink, a wave or a motion that ends where it began.
   - **Loop: Additive** starts each pass where the last one ended. A step becomes a walk across the Stage and a quarter turn goes on turning, while anything that ends where it began, such as the bob of the step, just repeats.
   - **Loop: Back and Forth** plays the keys backward, then forward again.
3. To repeat only a part, pick the keys of that part first (several keys of one lane), or choose **Loop Options** and set where the loop **starts at**: the first key, a number of **frames before this key (relative)**, which goes along when you move the key, or **a fixed frame (absolute)**.

- The Timeline shows a loop as a pale band with a tick at every pass. The Graph draws the curve on through the loop, and an arrow from the key back to its start: drag the tip of the arrow to change the start.
- In the Graph a loop goes on the picked channel alone, so the X of a walk can be additive while its rotation repeats at a length of its own.
- Everything with keys can loop: Move and Scale, bones, warps, filters and effects, volume, a Palette lane, the camera and point keys. Line boil has its own Start and Stop keys instead.
- A new key inside a loop ends it there. A second loop can follow on a later key.
- **Write Loop as Keys** puts the keys of every pass on the Timeline, to change them one by one. **Remove Loop** takes the loop away and the value holds again.
- Content, **Keyframe tools** has the same commands. With no key picked they act on the last key of every lane of the selected blocks.

### Warp and Distort

Both are effects now, with Bones: on the **Action** menu in Keyframe mode they are under **Filter**, in its Deform group (no longer under Move), and they are in **Add Effect** and in the Build panel's **Layer FX**. Each has a card and handles on the Stage. Movies made before keep their Warp, Distort and Bones keys as they were.

- **Distort** skews the picture by its four corners. Drag a corner.
- **Warp** bends it through a mesh of nodes. Drag a node. **Mesh size** on the card picks 2x2 up to 6x6; the shape you made is kept when the size changes.
- **Vector drawings and shapes bend as paths.** Their curves go where the nodes or corners take them, and the lines are drawn along them afterwards. An outline keeps its width and stays one smooth curve, and what you draw beside the box later stays whole next to it. The same goes for a group in which everything is a Vector drawing or a shape. A drawing with text, a placed picture or a live group in it bends as a picture, and so do painted drawings, photos, videos, text and groups with one of those: a line in them gets wider where you stretch it.
- **Keep Line Width** on the card is for everything that bends as a picture: painted drawings, Flipbooks, images, text and mixed groups. The lines in the picture are found and drawn again along the bend, as wide as they were, with the colors under them going along. It is one switch for the block, on the cards of Warp, Distort and Mesh alike. It works best with clean lines that are darker than the fill or stand on nothing; a rough pencil line becomes an even one. What is as thick as it is long, such as a pupil or black hair, bends with the picture. The first time each drawing shows, finding its lines takes a moment. The switch is not there for Vector drawings and shapes, which keep their lines by themselves, nor for videos and blocks with bones.
- **On a group, or on what is inside it.** Pick a group to bend it as one, or pick a group or layer inside it to bend that part alone. One group and the parts inside it cannot both have Warp or Distort. When one is there already, a question says where it is, and **Remove and Add** takes it off there and puts the new one here, in one undo step. Two layers beside each other can each have one.
- Each drag writes a key at the Playhead. **Reset** puts every node back at the Playhead, and **Done** closes the card.
- The offsets are in the picture's own pixels and apply before move, scale and rotation.
- The mesh and the corners sit on the block's box, the area its drawing covers, as the Warp and Distort of Draw & Paint and Flipbook Edit do. For a Flipbook or a Vector drawing that changes size from frame to frame, the box covers every frame, so a bend keeps its place. Anything drawn outside the box later is not bent and stays whole. A shape of a Vector drawing that reaches into the box a little stays as it is too; one that lies mostly in it is bent. A painted picture that goes on across the edge of the box is taken along softly beside it, without a tear. Warp and Distort keyed in earlier versions keep the whole canvas, so older movies look the same.
- In Perform mode, dragging a node while the movie plays records its keys, and one undo removes the take.
- The card opens from any Timeline view. In the Sequencer it hangs on the Playhead's pill; in Channels, Graph and Schematic, where that pill is not shown, it opens on the Timeline's tab strip.
- A bend, a skew or a posed bone draws the picture in one piece. Before 0.96.0, a strong squeeze left thin white lines along the mesh.
- A picture larger than the movie's frame, such as a photo you made smaller, bends whole. Before 1.9.0 Warp, Distort and Bones cut it at the size of the frame.
- **Mesh lines** on the card draws a square grid on the picture, only where it is drawn, before the bend, so the lines follow the Warp or Distort like contour lines. The swatch beside it sets their colour, and 16, 32 or 64 sets how many cells fit across the box's longer side. The lines are part of the picture: the Stage, the preview and every export show them. Turn the button off to remove them; undo works too.

![A fish drawn with a thick black outline in the nodes of a Warp, its nose pulled thin and its back pulled up. The outline is one smooth curve and equally wide all the way round.](img/warp-outline.webp)

![The same painted face pulled out to the right by a Warp, twice. On the left its outline is thick at the tip, on the right, with Keep Line Width, it is equally wide all the way round.](img/keep-line-width.webp)

### Mesh

![A fish on the Stage in a mesh of points, its tail and its head turned, beside the Mesh card.](img/mesh-deform.webp)

A Mesh is a net of points you lay over a drawing and pull. The picture bends with the points, and the drawing itself is never changed. It goes on a Drawing, a Flipbook, a Vector drawing, a picture, a video, a text, a shape or a whole group, and on what is picked inside a group. Open **Mesh** as you open Warp: Action menu (Filter, Deform group), Add Effect or Layer FX. The card has two parts, **Contour** and **Deform**.

**1. Contour** is the net itself. The picture lies at rest here and nothing bends.

![The Mesh card with the Auto-Trace settings, and the outline it traced round a fish.](img/mesh-contour.webp)

- **Auto-Trace** draws the outline for you, from what is not transparent, and puts points inside. **Detail** is how closely it follows the edge, **Concavity** how far it goes into gaps, **Uniform** how even the points stand, **Alpha** how opaque something has to be to count, and **Padding** how much room it leaves. The outline changes as you drag. For a Flipbook, a group or a Vector drawing that changes, it is wide enough for the other frames too.
- **New Contour** is for drawing the outline yourself. Click round the part you want; a click on the first point, a double-click or Enter closes it, Delete takes the last point back and Esc gives it up. What lies outside is hidden, so this cuts a part out of a picture. **Show What Is Outside** brings the rest back, and it goes along with the edge.
- **Points inside.** Click on the picture to add one. The next click joins its point to it with an edge that the triangles keep: draw one along a mouth or an elbow, so that the picture bends there and not across it. Esc ends the line; Shift adds a point without an edge. A click on a line of the outline adds a point to the outline.
- Drag a point to move it. Alt-click takes it out, and Ctrl-click (Cmd on a Mac) takes a drawn edge out. Delete removes the picked points.
- **Generate Points** adds points where there is most room; press it again for more. **Clear Inside** takes away those without a drawn edge. **Reset Contour** goes back to the box you started with, without lines.
- You can change the net later. Keys you set stay, and new points take over the motion of the place where you put them.

**Straight lines** cut the picture into boxes, for a net that goes by the parts of a drawing: a line at the chin, one at the shoulders, one at the hands. They lie across the outline, whether that is the box, traced or drawn by you.

![The Mesh card with the Generate Lines settings: horizontal and vertical lines over a fish, placed by its shape, with the line at the root of its tail picked.](img/mesh-lines.webp)

- **Add Horizontal** and **Add Vertical** put one more line in the widest gap. **Generate Lines** lays up to 16 of each at once: **Even** at equal steps, **Square** in square boxes (the slider you move sets their size), or **By Shape** where the drawing gets wider or narrower most.
- **Every line moves by itself.** Drag it, or type its **Position**, counted from the left or the top of the outline. Drag a crossing to move both of its lines. A line stops short of the next one. So boxes can be as large, small, wide or narrow as each part of the drawing needs.
- Shift-click picks several lines. Alt-click, Delete or **Remove Line** takes a line out, and **Clear Lines** all of them.
- **A point stands wherever two lines cross** and wherever a line meets the outline. These points go with their lines, so in Contour you move the line and not the point. Points and edges of your own can stand in the boxes too.
- Lines stay when you trace or draw the outline anew: they are cut off at the new one.

**2. Deform** moves the points and writes keys.

- Put the Playhead where you want it and drag a point. Shift-click or drag a box round several to pick them, then move them together, turn them by the round handle or size them by the box. Alt sizes from the middle, and the side handles stretch one way.
- **With straight lines, click a box** to pick its four points, or click a line to pick every point on it; Shift-click for more. Then drag, turn or size them as one: the top line of a box round a figure for a stretch, one box for a cheek.
- **The lines stay straight** from point to point while you pull. The picture goes through every point and runs on smoothly from box to box, so an outline stays one clean curve. With **Smooth Bends** off it goes straight along the lines too.
- **One point can be turned and sized too.** It has a ring with two handles: the picture round the point turns or grows with it. Points turned together stay a stiff piece on the way from key to key.
- **X**, **Y**, **Rotation** and **Scale** take typed values for what is picked.
- Every drag writes keys at the Playhead for the points it moves. **Key Selected** and **Key All** hold a pose without a change, and **Reset Points** puts the picked points, or all, back. In Perform mode the drag plays the movie and records.
- **Smooth Bends** rounds the bend off between the points. Without it every triangle stays flat, with creases between them.
- **Vector drawings and shapes bend as paths.** The Mesh moves their curves and the lines are drawn along them afterwards, so an outline keeps its width however far you pull, and stays sharp at any size. This is so with Smooth Bends on and no bones on the block, and also for a whole group in which everything is a Vector drawing or a shape. A drawing that also holds text, a placed picture or a live group bends as a picture, and so do painted drawings, photos, videos, text and groups with one of those: a line in those gets wider where you stretch it, unless **Keep Line Width** is on (see Warp and Distort).
- **Show Triangles** and **Dim Picture** help you see the points.

![A figure in a net of straight lines, its two lower corners pulled out and its middle up. The thick outline is one smooth curve and as wide as before all the way round.](img/mesh-outline.webp)

**Influence Neighbors** takes the points round the picked ones along, less the farther away they are, so that a pull fades out by itself.

![A fish whose tail is turned with Influence Neighbors on: the ground it covers is tinted, the points are filled by their share, and the card shows Radius and a Custom falloff curve.](img/mesh-influence.webp)

- **Radius** is how far it goes, in percent of the longer side of the net. The ground it covers is tinted on the Stage, and every point is filled as far as it will go along.
- **Linear** lets go evenly, **Smooth** softly at both ends. **Custom** shows a curve with two handles to drag: the left side is at the picked points, the right side at the end of the radius, and the height is how much of the pull is left.
- It works for moving, turning and sizing, for typed values and in Perform mode, with straight lines and with any other net. The distance counts from the nearest picked point.
- The points taken along get keys of their own. Turning Influence Neighbors off later changes nothing that is keyed. The settings stay for the next time.

Good to know:

- Each point has its own rows in Channels and the Graph (**Point 3 X**, **Rotation** and so on). They loop, copy and paste as other keys do; pasted on a block without a Mesh they bring the net along.
- What you draw beside the box of a Mesh later stays whole where it is. Only an outline you traced or drew hides what lies outside it; **Show What Is Outside** brings that back.
- Where a net folds over itself, such as an arm swung over the body, the part that went farthest lies on top.
- **With bones on the same block**, the Mesh bends the picture first and the bones move the result, so the points ride on the bones. That suits a face or cloth on a rigged figure. Nothing is hidden outside the outline then. With Warp or Distort on it too, those come last.
- **Remove Mesh** takes the net and its keys off, in one undo step.

### Bones

![A figure on the Stage with its skeleton, one arm raised and one knee bent, beside the Bones card.](img/bones-pose.webp)

Bones pose a drawing, a picture, a video or a text block with a skeleton. Pick the block in Keyframe mode and open **Bones** from the Action menu (Filter, Deform group), Add Effect or Layer FX. The card has three parts: **Rig**, **Pose** and **Binding**. Each begins with **Bone**, and what stands below is for the bone you pick there or on the Stage. Drag the card by its title when it covers the picture.

1. In **Rig**, choose **Person** or **Chain** and press **Add Skeleton**. It is laid into what the block shows, and its joints go to the middle of the arms, legs or tail they land on. Or draw bones yourself with **Draw**: each drag adds a bone to the end of the last one, and Alt starts a new chain.
2. Still in Rig, press **Move Joints** and drag the joints that are off. The picture stays as it is while you rig. A picked bone has a **Name** and a **Parent**, the bone it hangs from. Names that end in L and R are what Flip Pose goes by. **Delete bone** hangs what was on it from its parent; Shift and Delete takes that out too.
3. In **Pose**, put the Playhead where you want it and drag. A bone turns, and its tip pulls the bones before it along, so pulling a hand bends the elbow. Each drag writes keys at the Playhead. In Perform mode the drag plays the movie and records.

**In Pose:**

- **Tips Pull the Chain** off: a tip turns its own bone only.
- Shift and a drag on a tip makes the bone longer or shorter.
- Drag the joint of a bone that stands free to move it, such as the hips.
- **Save Pose** keeps the pose on the card, and a press on its name puts it at the Playhead. **Flip Pose** changes left and right over. **Reset pose** goes back to rest.
- **Smart Pose** ties the other bones to one bone. Turn that bone, shape the others to go with it, then press Smart Pose: a knee that bends as the thigh rises, a shoulder that lifts with the arm. One smart pose can be made for each direction the bone turns in.

**What a bone does by itself**, in Pose with a bone picked:

- **Keeps Its Own Angle**: it goes along with its parent but does not turn with it, as a foot does on the ground.
- **Turn Limits**: how far it may turn, shown as a fan on the Stage. Pulling a tip keeps to them.
- **Stretch**: how much longer, and with it thinner, the bone may get to reach something.
- **Squash**: how much shorter, and with it thicker, the bone may get when it is pushed together. Push a tip or a target toward the start of its chain: the bones that may squash get shorter first, and the limb bends once they are as short as they may be. A spine squashes before a jump, a leg gives as the foot lands.
- **Turns With**: it follows another bone's turn by an **Amount**. Below zero it turns the other way, so a head can stay level as the chest leans.
- **Reaches For**: the bones up to this one reach for the start of another bone. Draw a bone by itself at a foot, pick the shin and choose that bone: the foot stays there while the hips move.
- **Springs**: the bone swings behind the motion, as hair, tails and ears do. **Looseness**, **Swing** and **Pull Down** set how. It needs no keys and is the same every time the movie plays. Split, trimming, Freeze Frame, Ungroup and a new frame rate with Keep timing leave the swing as it was.

![The Binding tab with the right forearm picked: the two layers of the arm are ticked, Mesh is chosen, and on the raised arm, which shows its mesh, the forearm is red where it moves with the bone.](img/bones-binding.webp)

**Binding** says what each bone moves, and how. Work from bone to bone:

1. Pick the bone under **Bone**, or click it on the Stage.
2. Under **Drawings**, **Layers** or **Shapes**, tick what goes with it. At first the ticks show what the bone runs through, which is often right as it is. A tick on a group takes all that is in it along, and a dash says that the bone holds a part of it.
3. Pick the way the bone holds it: **Weights**, **By Point**, **Mesh** or **Rigid**.
4. Go on to the next bone. Every bone keeps its own ticks and its own way, and shows them again when you come back. What you set for one bone never changes another's.

The list has the names of the Layers panel, in its order, and what is in a group stands under the group's name. **All Bones**, at the top of **Bone**, sets the way of every bone that has none of its own. **Reset Binding** gives the bone what it runs through again; with All Bones it does so for the whole skeleton. What you painted stays.

| Way | What it does | Good for | Speed |
|---|---|---|---|
| **Weights** (the usual one) | Blends the bones at the joints | Arms, legs, a torso, long hair | Slowest |
| **By Point** | Gives the points nearest to the bone to it alone, with nothing blended | Sharp corners, head and body turns | Fast |
| **Mesh** | Lays a mesh of its own over each drawing and layer, with as many **Polygons** as you set (2 to 8000). A Vector drawing shares them out among its shapes | Many polygons on a face, few on a boot | By the number of polygons |
| **Rigid** | What is ticked goes with the bone in one piece and never bends | Glasses, a hat, a sword, cutout limbs | Fastest |

- **Several bones can hold one drawing**, as the bones of an arm do. Where they blend, the joints are soft. A bone with **Rigid** or **By Point** keeps the part nearest to it to itself. The number beside a row, such as **+2**, says how many other bones hold that drawing too. Press it to give the drawing to the picked bone alone, for a hat or a whole head.
- A drawing that you take from every bone, such as a shadow on the ground, stays where it is while the bones move.
- With **Weights** or **Mesh**, paint on the picture to give the picked bone more, and hold Alt or pick **Subtract** to take away. Red moves with the bone, blue does not.
- The brush paints on one thing at a time: on the top drawing, layer or shape under it that the bone holds. Press the small brush beside a row, or Ctrl-click the drawing on the Stage (Cmd-click on a Mac), to show and paint that one alone, also where another lies over it. Press it again to see all. Lines and colors on layers of their own are painted together, unless you pick one of them.
- A limb needs a few polygons to bend: where several bones move a drawing, **Mesh** uses at least 8 for each of them.
- With **By Point**, paint over points to give them to the picked bone, and hold Alt to take them away.
- With **Rigid**, a click on a drawing on the Stage ticks it for the bone or takes the tick away. Picked for **All Bones**, every drawing, layer or shape goes with the one bone that suits it best, a whole arm with the bone at its shoulder.
- **Clear Painting** undoes the painting of the picked bone, on what is picked or, with nothing picked, everywhere.
- **Strength Area** is the light area around the picked bone: how far around itself the bone moves the picture. Drag one of the two dots on the edge of that area, or set the slider. At 0 the bone moves nothing and only leads other bones. **Moves as One Piece** keeps what lies nearest to the bone from bending, for a head or a shoe.
- **Skin mesh** sets how fine the mesh is that pictures bend on, for all bones: **Fine**, **Normal** or **Coarse**.
- In a **group**, every drawing bends by itself, so a raised arm leaves the body behind it alone, and only the drawings a bone runs through are moved by it. Groups that got their skeleton before 1.6.0 still bend as one picture, exactly as they did; tick **Drawings Bend One by One** in Binding to change that, which also plays much faster.
- In a **Vector drawing** every shape bends by itself. A bone moves the shapes it runs through, so an arm in front of a body leaves the body as it is, and small shapes such as eyes go with the bone nearest to them. Turn **Shapes Bend One by One** off in Binding to bend the drawing as one picture, also the text and pictures in it, which otherwise turn as one piece.
- In a drawing made of pixels with several **layers**, every layer bends by itself, and so does every row of a Flipbook. Put an arm on a layer of its own and it leaves the body behind it alone. Layers that lie on the same bones, such as the lines of a figure and its colors, stay together. Drawings that got their skeleton before 1.6.0 still bend as one picture; tick **Layers Bend One by One** in Binding to change that. For a drawing in a group, press the small brush beside it first: its layers then stand under it in the list.
- Within one layer, bones follow what is painted: an arm that hangs beside a body does not take the body along across the gap. An arm painted on the body's own layer is one piece with it, so give it a layer of its own for wide moves.

**With other blocks:** right-click a block and open Transform, **Parent**. The blocks are listed by the names of their layers, and under a block that has a skeleton its bones. A hat hung on the head or a cup on the hand goes along with it. The **Parent** view of the Schematic shows all these links and sets them by dragging.

Bones have keys like everything else: they are in the Timeline and the Graph by their names, and they loop. Skeletons made before 1.4.0 bend exactly as they did. **Bone color** changes the skeleton's colour on the Stage, for a drawing in the same colour as the accent, and **Accent** goes back to the theme's. That choice is kept for the next session and is never part of the movie.

## Camera

![The Camera tab of the Build panel with Camera mode, the Camera moves length buttons and the tiles of the moves.](img/build-panel-camera.webp)

The camera pans, zooms and turns the whole movie. Turn **Camera mode** on with the camera button in the Timeline's top row, or with the first row of the Build panel's Camera tab. Then drag the camera frame on the Stage to pan, a corner to zoom and the round handle to turn: each drag sets camera keys at the Playhead, on the Camera lane at the top of the Timeline. A track set Fixed to screen ignores the camera. Subtitles are drawn after the camera, so a camera move never shifts them.

### Camera moves

![A looping demonstration: the camera pushes in on a park scene with a girl standing beside a bench.](img/demo-camera-push-in.webp)

A camera move writes the camera keys for you. Open the **Camera** tab of the Build panel, choose a **Length** of 0.5, 1, 2 or 4 seconds (2 seconds unless you chose another; it is remembered), and click a tile. Each tile has a small moving diagram of what the camera does.

- **Push In** moves the camera closer to the middle of the frame, and **Pull Out** moves it back and shows more.
- **Pan Left** and **Pan Right** turn the camera sideways, and **Tilt Up** and **Tilt Down** tip it.
- **Push In on Selection** moves in until the selected content fills the frame. With nothing selected it says "Select something to push in on."
- **Whip Pan** swings in fast from the side and settles on the framing the camera has at the Playhead.
- **Slow Drift** floats the camera a little, as if held by hand.
- **Shake** shakes the camera hard and then calms it down.
- **Reset Camera Here** takes the camera back to the whole frame. Where it is already there, it says "The camera is already at rest here."

A move starts at the Playhead, writes camera keys for the length you chose, and plays once; the Playhead then goes back to where the move starts. It is one undo step. Camera keys that were already inside the move's stretch are replaced, and the key at the start takes the camera as it is there, so nothing before the move changes. A move needs room after the Playhead: when there is none, the tab says "Move the Playhead earlier: a move needs room after it." Where the camera is level and the move starts inside the movie, a move zooms in just enough that no edge of the movie shows. The same moves are in Movie · Camera Moves, as Camera Move: Push In and so on.

The tab's **Transitions** tiles (Crossfade, Dip to Color, Wipe, Push and Remove Transition) are the five group transitions of Transitions in Compose, with a moving diagram each. They act inside the selected group, at the cut nearest the Playhead between two touching blocks, so they are greyed out until a group like that is selected.

### Depth

![The Depth part of the Camera tab: each picture track with its depth step, and the Spread Tracks by Depth and Flatten Depth rows.](img/build-panel-depth.webp)

**Depth** makes the camera move far things less and near things more, so a pan or a push shows layers sliding past each other. Every track has a depth step:

| Step | How much of the camera's pan and zoom the track takes |
|---|---|
| Far background | a quarter |
| Background | half |
| Middle | three quarters |
| Normal | all of it (the default) |
| Foreground | one and a half times |
| Close foreground | twice |

- **For one track**, right-click its name and choose **Depth**, then a step.
- **In the Camera tab**, the **Depth** list shows every track that holds a picture, the front one first, each with its step in a menu. A click on a row selects that track. A track fixed to the screen is greyed out, since depth does not apply to it.
- **Spread Tracks by Depth** gives the picture tracks a step each, from Far background at the back to Close foreground at the front, in one undo step. It needs two or more picture tracks. A starter scene has one track for its background and one for each prop, so one press gives it parallax.
- **Flatten Depth** sets every track back to Normal. Both are also in the Movie menu.

Depth shows only when the camera moves, in Camera mode or through a camera move.

## Perform

Perform records a gesture instead of placing keys by hand.

1. Select a block and switch to Perform (Ctrl+2). A banner says Ready.
2. Press on the block on the Stage and drag. The movie plays and your motion is recorded as keys at the movie's frame rate. The banner says Recording.
3. Lift to pause. Press and drag again to continue. A take stops where playback ends: at the movie's end, or at the end of the loop range or of the visible part of the Timeline when playback loops those.
4. Undo once to remove the whole take.

What you grab says what is recorded, as in Keyframe:

- **The block**: its place. **The turn handle**: its rotation.
- **A corner**: its scale, each axis on its own; hold Shift to keep the proportions.
- **A side**: a stretch along that axis while the other side stays where it is; with Shift the whole block scales. A move recorded before goes on underneath.
- **A side with Ctrl held** (Cmd on a Mac): its skew, Skew X from the top or bottom and Skew Y from the left or right. Shift steps by 15 degrees.
- While you drag, **R** turns and **S** scales as well.
- **With several blocks selected**, the box around them has the same handles, and each block records its own keys.

**Modifications** (the gear in the banner): **Motion filtering** thins the keys while keeping the visible motion, and **Roll sensitivity** sets how much a pen's barrel roll turns the block. Sliders on the block's card (opacity, blur and the other filters) also record while the movie plays.

## Characters

A character is a Group whose inner blocks are named parts: a head, a body, arms, legs, a mouth. FormMorpheus keeps the names, so actions, lip-sync and the link to a vector app know which block is which. A character shows a small person glyph on its Timeline chip.

There are three ways to get one: build it in the **Character Builder** by choosing, start from one of the **26 starter characters** in the Characters panel, or draw it yourself in a vector app and open the SVG.

### The Character Builder

![The Character Builder with the Maya preset shown in the side view, the View row above the preview and the Look tab on the right.](img/character-builder-views.webp)

Choose **Build a character** at the top of the Characters panel, Content · **Character Builder...**, or Character Builder in command search. A large window opens in three columns.

- **Presets** on the left: the built starter characters, grouped as Women, Men and Specials, under a first group, **Mine**, that lists the characters you saved. With none saved it reads "Characters you save appear here." Press one to start from it; a saved one opens again with its recipe. Its name and what it is (The optimist, Woodland fox, ...) show above the preview.
- **The preview** in the middle shows the character as it will be added, redrawn as you change it. A **View** row above it turns the character: Front, Three-Quarter, Side and Back, and a Flip button that mirrors it. See Character views.
- **Look**: the name; the kind (Human, Robot, Alien, Monster, Fox, Dino or Sprout); skin; the body sliders Height, Build, Shoulders and Head size, and Frame A or B; and the face: eye color, Jaw, Lashes, Blush, Freckles, Earrings, Glasses, facial hair (None, Stubble, Mustache, Goatee, Full) and lip color. A kind dims the face options it does not draw: a robot has no jaw or lip color, for example. Each row of swatches ends in a custom color.
- **Frame A and Frame B** are two body frames to build on, not two appearances for one character. Choose one and the character has that frame: **A** is the lighter one, with narrower shoulders, waist and neck, slimmer arms and legs and smaller hands and feet; **B** is the broader one, with wider shoulders and waist, thicker arms and legs, a thicker neck and larger hands and feet. The body sliders then work on top of the frame. It changes the shape of the body and nothing else: skin, face, hair and outfit stay. The Women presets start on A and the Men presets on B (a special has its own), and you can set either frame on any preset or kind. Use it to pick the basic body first, then fine-tune with Height, Build and Shoulders. To keep two looks of one character, save them as two characters under two names. Nothing compares or switches between A and B once the character is built.
- **Hair**: 16 styles and None, and the hair color. A fox shows a tuft between its ears for any style but None; for a dino the hair color paints its crest and the spikes on its tail, and for a sprout its leaves and petals, so their styles are dimmed. A note beside the last style says so.
- **Outfit**: 16 outfits (Tee & Jeans, Hoodie & Joggers, Business Suit, Sundress, Athletic, Lab Coat, Chef, Hi-Vis Crew, Tuxedo, Winter Puffer, Hero Suit, Pajamas, Overalls, Varsity Jacket, Cardigan and Scrubs), each with a color for each of its three pieces. **Reset colors** puts back the outfit's own.
- **Randomize** makes a new look of the same kind, and **Reset** goes back to the preset you started from.

At the foot, **Add to Movie** puts the character in the open movie at the Playhead on a track of its own, in one undo step, at its own spot across the frame (on a starter scene's floor, standing on it), and the builder closes. **Save to Characters** keeps it in Mine with its recipe, asking before it replaces a saved name; the new character shows in the Mine group at once, marked as the one you are working on. The window stays open after a save, so you can change the look and save or add it.

### A built character's parts

A character from the Character Builder, a built starter included, is an ordinary character with a part for each piece, each following the part it hangs from and turning about a pivot at its joint:

- `hip`, with `body` on it, and `neck`, the arms and the `head` on the body
- `arm-l` and `arm-r` (the upper arms), each with its `forearm` and its `hand`
- `leg-l` and `leg-r` (the thighs), each with its `shin` and its `foot`
- on the head: `eyes`, `brows`, `mouth`, `hair-front`, `hair-back` and `hair-sway` (the hair that swings), and `head-behind` and `head-acc` for what an outfit or a kind draws behind or on the head
- what the outfit or the kind adds: `skirt` on the hip, `cape` and `hood-back` on the body, and a `tail` on the hip for a fox or a dino
- `shadow`, the shadow on the floor, which follows nothing

`-l` is the character's own left, on your right as it faces you. A piece the look does not draw makes no part, so a character in trousers has no `skirt`. The `mouth` is a mouth chart of the eight shapes drawn to match the face, so Lip-sync from Sound works on it at once. Every part can be picked, moved and keyed like a part of any character, and the starter actions know these names.

### Character views

![One character from the Character Builder shown four times on a stage scene, from left to right in the front, three-quarter, side and back views.](img/character-views.webp)

A character made in the Character Builder can face the front, three-quarters, the side or away from you, and it can be flipped to look the other way. The views are drawn from the character's recipe, so the same look, outfit and colors carry over.

- **In the builder**, the **View** row above the preview (Front, Three-Quarter, Side, Back) and the **Flip** button turn the character before it is added. See The Character Builder.
- **On the Stage**, select a character and choose Content · **Character View**: **View Front**, **View Three-Quarter**, **View Side**, **View Back** and **Flip Character**. The same rows are in the content's right-click menu and in the **Character view** section at the end of the Build panel's Characters tab. The view the character has is ticked.
- **What stays.** The character is built again in place from the new view in one undo step, and its keyframes, actions and strips, lip-sync and place stay, matched by part name.
- **Which characters.** A character made in the Character Builder, a built starter or a saved one included. The five drawn starters (Kofi, Ines, Marisol, Bram and Noor) and a character from an SVG or a drawing have one drawn view, so the rows are greyed out for them.
- **Limits.** The side view is a near profile, not a full one. The starter actions are drawn for the front view and play as they are in the other views. The three-quarter and side views face the right of the Stage; Flip makes them face left.

### Edit in Character Builder

Select a character made in the Character Builder and choose **Edit in Character Builder...** on its block's menu (or in Content and command search). On a built starter's row in the Characters panel, **Open in Character Builder** starts the builder from that starter.

When the builder opens on a character in the movie, **Apply** takes the place of Add to Movie. Apply builds the character again from the new look in one undo step and keeps its keys, actions, strips and lip-sync, matched by part name. A part the new look no longer draws (a skirt when the outfit changes to trousers, hair when you choose None) is **hidden** with its keys, not deleted, and the notice names it; it comes back with its keys when a later look draws it again.

A built character keeps its recipe, also when you save it to Characters. Update from Source... with an SVG of your own drops the recipe, so the builder no longer offers to paint over the art from your file.

### A character from an SVG

Draw the character in a vector app with **one group per part**, and open the SVG with Import (Ctrl+I) or drop it on the window. It arrives as one Group named after the file, already a character, with one part on its own inner track for each group.

- **Names.** A part is named by its label in the editor, then its `data-name`, then its `id`, then Part 1, Part 2 and so on. A name used twice gets a number.
- **Parts inside parts.** A group inside a group is a part of its own, parented to the part it sits in, so turning an arm turns its hand. A layer group of an editor, and a lone wrapper group that holds only groups, are opened and not made parts.
- **Loose shapes.** An SVG with no groups does not become a track for every shape. Shapes outside any group that sit side by side (paths, rectangles, circles, ellipses, lines, polygons and polylines) are read as one part; a group, text or a picture between them ends the run and starts another. A single run is named after the file, several are Part 1, Part 2 and so on, and a run of one shape is a part named by its label.
- **Hidden groups.** A group hidden in the file, whether hidden (`visibility="hidden"` or `collapse`) or not displayed (`display="none"`, or `display:none` in its style, as many vector apps hide a layer), arrives as a part that is hidden, with its art inside, so showing it brings the drawing back instead of an empty block. A group or shape with an opacity of 0, as some vector apps hide a layer, is kept hidden the same way. The parts of an editor layer that is not displayed arrive hidden the same way. A single shape hidden in the file (display none, visibility hidden, or opacity 0) arrives as a hidden shape in its part, not dropped. A mouth drawing that is not displayed in a mouth chart is still left out.
- **Paint order.** The order of the file is the order of the Stage: what the file paints behind stays behind, and a part keeps its place in front or behind even when it sits in another part's group. A part the export wrote outside its parent's group names that parent in `data-fm-parent`, and it is parented to it again.
- **Pivots.** A part turns about its pivot, so put it where the joint is: the shoulder for an arm, the hip for a leg, the neck for a head, the wrist for a hand. Draw a small mark inside the part's own art and give it the id `pivot`, an id that starts with `pivot-`, or `data-role="pivot"`; its centre becomes the pivot and the mark is left out of the art. A part with no mark turns about the middle of its box.
- **Shapes and pictures.** Paths, rectangles, circles, ellipses, lines, polygons and polylines with solid, linear or radial paint open as Shapes you can still edit. A part that holds text, pictures, reused elements, filters, masks, clipping, patterns or markers, or a filled shape that cuts a hole in another, opens as a picture (a Drawing you can touch up in Draw and Paint). The notice after the import names each such part and says why.
- **Size.** The art keeps its pixel size. It is shrunk only when it is larger than the movie, and is centered. When the file's `viewBox` and its width and height are not the same shape, its `preserveAspectRatio` decides where the drawing sits: aligned to a side of the size (`xMin`, `xMid`, `xMax` with `YMin`, `YMid`, `YMax`), or filling the size with `slice`. `none` stretches it, and a file that says nothing is centered.
- **A mouth chart.** An SVG whose top-level groups are named for the mouth shapes (Rest, MBP, AI, E, O, U, FV and L / th, at least six of them) opens as one Flipbook with a drawing for each shape, named as Lip-sync expects.
- **A mouth chart inside a character.** A part whose own groups are named for the mouth shapes the same way (at least six, and no more than ten) opens as one Flipbook with a drawing for each shape, keeping the part's name, pivot and parent, and it becomes the character's mouth, so Lip-sync from Sound works on it at once.
- **A mouth rests.** A character's mouth, a starter character's included, shows its Rest drawing for the whole block and stays there until Lip-sync from Sound writes shapes. It does not run through the eight drawings by itself.

An SVG that holds nothing FormMorpheus can read is refused with its name.

### Start from an existing character

The quickest template for your own character is one that already exists. To see its layout, change it and keep the original:

1. Put the starter or built character in a movie (Add to Movie in the Characters panel), select it and choose File · Round Trips · **Character as SVG for Vector App...** (see Working with a vector app). It is written with one group for each part, named for the part.
2. Open the file in your vector app and change the art. Keep one group for each part and keep the group names. Move a part's pivot mark if a joint should turn somewhere else.
3. Save the edited file under a **new name**. Saving it over the exported file would change the original character too, because the desktop app links the character to the file it wrote (see The source link).
4. Choose Import (Ctrl+I) and pick the new file, or drop it on the window. It arrives as a new character, named after the new file, on its own track. The character you sent out is not touched.

The importer asks for no fixed list of part names: any name works, and the file's own group names become the part names. A few names matter because the app looks for them:

- `head`, `body`, `arm-l`, `arm-r`, `leg-l` and `leg-r` are what the starter actions move. A part with another name is left still when you apply an action, and a name the character lacks is skipped with a note. A built character adds `hip`, `neck`, `forearm-l`, `forearm-r`, `hand-l`, `hand-r`, `shin-l`, `shin-r`, `foot-l`, `foot-r`, `eyes`, `brows`, `hair-front`, `hair-back`, `hair-sway`, `shadow` and others (see "A built character's parts"); the builder's own action versions use them.
- `mouth` is the part Lip-sync from Sound writes into. It works when the part is a mouth chart: inside it, one group for each mouth shape, named Rest, MBP, AI, E, O, U, FV and L / th (at least six, and no more than ten groups).

How the parts are parented follows the groups. A group inside another group is a part of its own, parented to the part it sits in, so turning an arm turns its hand. A part written outside its parent's group names that parent in `data-fm-parent`, and it is parented to it again. A part with no group above it has no parent. The order of the file is the order on the Stage, back to front. The notes under "A character from an SVG" cover pivots, hidden groups, shapes and pictures.

A drawn starter's exported file has only the nine parts named in the Characters panel, which makes it the simplest template to start from.

### Make Character

For a Group you built by hand, select it and choose Content · **Make Character...** (also on the block's menu, in the Action menu as **Character**, and in command search). Type a name. The group's inner blocks become the parts, named as they are named on the Timeline, and the first inner Flipbook that holds a mouth chart becomes its mouth. It is one undo step. On a block that already is a character, Make Character names the parts again and keeps its actions.

### Picking one part

To move, turn or key one part of a character, such as an arm, pick that part.

- **Pick.** Double-click the character on the Stage (not in Perform mode) and the part under the pointer is picked. A part is found where one of its drawn pieces is, not by a box around it, and a thin part such as a lower leg, a forearm or a brow is found even when the pointer is a few pixels off its edge. On the Timeline in Compose, double-click the character's block to open its parts in place, then press a part's bar.
- **Pick another.** With a part picked, a click on another part of the same character picks that one. A press on the picked part keeps it.
- **Go back.** A press on the character away from every part goes back to the whole character. Escape leaves the part and keeps the character selected; a second Escape deselects.
- **What it changes.** While a part is picked, Move, rotate, scale, the pivot (Edit anchor, or dragging it), motion path nodes and the keys written in Keyframe mode apply to that part only, and the character's other parts do not move. A part on a locked track is not grabbed.
- **Its lanes.** In Keyframe mode the Timeline shows the picked part's own lanes under the character's block, in place of the character's, and a key you drag there belongs to the part.
- **It follows the group.** The part's box, handles, pivot and motion path sit on the part at every frame while the character or group moves, turns and scales, and a drag of the part follows the pointer under a turned or scaled group.
- **Effects on a part.** Layer FX, Add Effect and the Action menu put an effect on the picked part, also when the part is a group itself. Its card, Warp's nodes, Distort's corners, the Radial Blur center and the color picker of Chroma Key work on that part.
- **Not yet.** Flip and Reset in the box menu, and Bones, still act on the whole character.

### The Characters panel

View · **Characters** opens a panel beside the Stage with two lists. It sits on the left, so the Media Bin can stay open too.

- **Starter** holds 26 original characters, each row with its figure and what it is. Kofi, Ines, Marisol, Bram and Noor are drawn, with the nine part names of an SVG character (`head`, `body`, the arms and legs, a hand on each arm and the `mouth`). The other 21 are built in the Character Builder's style, with the parts listed in "A built character's parts": Maya, Ingrid, Zuri, Mei, Rosa, Amara and Jade; Leo, Karl, Arjun, Finn, Otto, Dev, Walt and Sami; and Bolt (a robot), Zib (a visitor from space), Moss (a friendly monster), Pip (a woodland fox), Rex (a little dino) and Sprig (a garden sprite). Every starter has a pivot at every joint and a mouth chart of eight drawings, so every action and Lip-sync from Sound works on it at once. A built starter's row also has **Open in Character Builder**. Starter rows cannot be renamed or deleted.
- **Mine** holds the characters you saved, each with its picture. A row shows a person glyph for a moment and then its picture, and the panel opens with both lists in place. Each row has **Add to Movie**, **Rename** and **Delete**. A character you made in the Character Builder also has **Edit in Character Builder**, which opens the builder on its saved recipe, with its name; a drawn or imported character has no recipe, so it has no such row. Delete moves the character to Recently Deleted.

**Add to Movie**, or dragging a row onto the Stage or onto the Timeline, puts an independent copy at the Playhead (or where you dropped it) on a new track named for it. Every part is new, so two copies of the same character move apart. A character saved from a larger movie is scaled down to fit. It is one undo step. Each character you add takes its own spot across the frame, so two never land on each other: the first at mid-frame, then to the right, to the left, further right and further left, each keeping its size and height. The spots are spaced for that size, so five full-height characters stand side by side in a 1920 by 1080 movie. A starter character added to a movie made from a starter scene stands on that scene's floor (see Starter scenes).

### Save to Characters

Select a character and choose Content · **Save to Characters** (or the same row on the block's menu). It is kept in the **Characters** folder in your data folder, one file for each character, and stays there after a restart. The data folder is not the folder you installed the app in: it is a folder of your user account, so an update that replaces the app leaves it alone. Where it is, and how to open it, is under "The data folder" in Preferences. The name is cleaned first, as a file name is (a slash becomes a space, so `A/B` is saved as `A B`), and it is that cleaned name that is compared with the saved ones. When it is taken, the dialog offers **Replace** or **Keep Both**, which saves the new one as "Name 2". Closing the question (Escape, the close button or a click outside) saves nothing. The saved character is a copy: later changes in the movie do not change it. Its actions go with it. A part's link to something outside the character, such as a hand parented to a prop on another track, is not kept in the copy; the links between the character's own parts are.

Deleted characters stay in Recently Deleted on Home for 30 days. Restoring one puts it back in Characters.

### Make a character talk

A **mouth chart** is the character's mouth drawn eight ways, one drawing for each sound shape: Rest, MBP, AI, E, O, U, FV and L / th. Lip-sync picks the drawing that fits each moment of a sound. Every starter character and every character from the Character Builder already has one as its `mouth`, so you do not need to make or import a chart; **Use as Mouth Chart** is only for giving a character of your own another mouth. A character from an SVG of your own has a mouth chart only when the file has one.

FormMorpheus does not speak by itself: the voice comes from a sound you make, record or import, and Lip-sync then moves the mouth to match it.

1. Put a character in the movie: Add to Movie in the Characters panel, or a starter or built one. Its mouth rests on its Rest drawing.
2. Get a voice onto the Timeline, in one of three ways. Each lands as a sound block at the Playhead.
   - **Record sound...** (Content · Add, or More in the Create card): you speak into your microphone while the movie plays.
   - **Import** (Ctrl+I) or a drop: a sound file you already have.
   - **AI Voice...** (Content · Add, or More in the Create card): you type the words, choose a voice and press Speak, and the app makes the speech (see AI Voice).
3. Select the sound block and choose **Lip-sync from Sound...** on its menu. The dialog starts with the sound you selected and with the mouth of the selected character, or, when none is selected, of the first character in the movie. Change either in its lists if needed, and check the **Frames** range.
4. Press **Lip-sync**. The app listens to the sound and writes the mouth shapes frame by frame in one undo step. Press Space to play: the voice and the mouth move together.
5. If you want the words on screen, open Content · Add · **Subtitles...** (see Subtitles). An AI voice adds its subtitle lines by itself. For a recording or an imported sound, select its block and press **Subtitles from this sound**, which needs the built-in voice set up and the listening model downloaded once.

What is automatic: the speech of an AI voice, its subtitle lines, and the listening and mouth shapes once you press Lip-sync. What you do yourself: choosing the voice, pressing Lip-sync and, for a recording or a file, asking for subtitles. Lip-sync is not run when a sound is added, and it does not follow a sound that you move or change afterwards: run it again.

### Lip-sync onto a character's mouth

Choose **Lip-sync from Sound...** on a sound block's menu, or on a character that has a mouth. In the dialog, the **Mouth flipbook** list starts with your characters, written as "Kofi (character)", and then the other Flipbooks. The default is the selected character's mouth. Choose **Lip-sync**, and the mouth inside the character takes the shape of the sound, in one undo step. The range is cut to the room on the mouth's own track and to the end of its character. Two copies of one character are told apart in the list, the second written "Kofi (character) 2".

Until you lip-sync, the mouth rests on its Rest drawing for the whole block; it does not cycle through the shapes.

### Use as Mouth Chart

A character with no mouth chart, or one you want to give another, can take one from an SVG. You do not need this for a starter or a built character, which have a mouth chart already (see "Make a character talk"). Select the character and choose Content · **Use as Mouth Chart...** (also on the block's menu). Pick an SVG of the eight mouth shapes (one top-level group for each shape, named as in "A mouth chart" above). The shapes become a Flipbook that replaces the character's `mouth` part, or, when it has none, a new inner track on top following `head`, and it is the character's mouth. It is one undo step, and Lip-sync from Sound then writes into it. A file that cannot be read says so and changes nothing; closing the file dialog does nothing. This works for any character, one that came from an SVG included.

## Actions

An action is a named piece of motion for a character: Move and Bones keys for some of its parts, kept with the character. Applying one writes ordinary keys on the parts' own lanes, so you can still change them in Keyframe mode and in the Graph editor. An action stores each key as a change from the part's resting place, so the same action suits characters drawn at other places and sizes.

### Apply an action

Select a character and choose Content · Actions · **Apply Action...**, or right-click the character on the Stage and choose **Apply Action...**, which opens the card where you clicked. A card lists the character's own actions, then the twelve **Starter actions**: Idle, Nod, Shake head, Talk, Wave Hello, Point, Walk in place, Run, Jump, Cheer, Dance and Sit. A looping action is marked **Loop**.

- With no loop range set, the action goes in once, from the Playhead.
- With a loop range (Alt+I sets its start and Alt+O its end), the action starts at the range's start, and a looping action repeats as many times as fit.
- The starter actions are written for a character that faces you, with parts named `head`, `body`, `arm-l`, `arm-r`, `leg-l` and `leg-r`. On a character with a `hip` and forearms (one made in the character builder) Idle, Walk in place, Run, Wave Hello, Jump, Dance, Talk and Cheer play the builder's own versions, which also move the forearms, shins, feet, `eyes` (a blink), `brows`, `hair-sway`, `shadow` and the `tail` of a fox or a dino, which swings with the hips; on such a character Sit folds the thighs toward you with the feet kept on the floor, and Nod, Shake head and Point move each part only by its own share, since the head and arms follow the body there. Run, Dance and Cheer (and the builder's Idle) ease in from the rest pose over their first few frames and back to it over their last. Talk, Run, Dance and Cheer (and the builder's Wave Hello and Jump) also set the shapes of a `mouth` that is a mouth chart, as Lip-sync does, and Clear Action puts it back to Rest; the other starters never touch the mouth. If your character draws its right arm on the other side, they are mirrored as they go in. Their moves are scaled to the character's own size, measured from its right leg (or from everything it draws), so Sit and Jump keep a small character's feet on the floor. Walk in place swings each arm against the leg on its own side. They are written at 24 frames a second and keep their speed in a movie at another rate. Your own actions are not scaled: they keep the pixels they were made with.
- An action starts from each part's rest pose, the move, turn and pivot the part has with no keys, not from what the part's keys show at the first frame.
- A part the character does not have is skipped, and the status line names it: "This character has no leg-r, so that part of the action was skipped." The parts a built character has and others may not (`hip`, the forearms, hands, shins and feet, `eyes`, `brows`, `hair-sway`, `shadow` and `tail`) are skipped without a note, so a drawn starter or your own SVG character takes every starter action as before.
- Keys outside the span the action takes are never touched. With a loop range the span ends at Out at the latest: a looping action repeats as many whole passes as fit and then one more cut at Out. Where a span is cut short, it gets a key at that frame with the action's own value there, so the motion stops cleanly instead of sliding toward the next key.
- Where two actions touch, they share one frame and each keeps its own keys: the frame belongs to the later action on the parts it moves. Clearing one keeps the other's keys and removes its own.

Each apply is one undo step. After an action is applied, or swapped, it plays once from its start and the Playhead goes back to where it was; a notice and the status line say "{action} applied to {character}". Playing it does not add an undo step, and pressing Stop ends it where you stopped.

### The strips

An applied action shows as a labelled **strip** along the lower edge of the character's block, counted in the character's own frames, so moving or trimming the block keeps the strip and its keys together. Press a strip: the block is selected, the strip is marked, and the same card opens. Choose another action to **swap** it over the same frames, or **Clear Action** to remove it. A swap stays inside the strip: a longer action is cut at the strip's end, so an action that follows keeps every key it had. **Swap Action...** and **Clear Action** in Content · Actions work on the strip you pressed last. A swap is one undo step, and undo brings the first action back with its exact keys.

To make a strip longer or shorter, select the character's block and drag either edge of the strip. A looping action plays for the new length, with its eases at both ends. A one-shot action is cut when you shorten it and holds its last pose when you make it longer. A strip stops at a neighbouring action. It is one undo step, **Action Length**.

### Walk

![The Stage's right-click menu opened on the dimmed backstage with Walk To Here as its first row, and a character selected.](img/walk-to-here.webp)

A character can walk across the Stage and stop where you choose. The starter action **Walk in place** is a walk with planted feet: each foot stays on the floor while it slides back, then lifts and swings through, so a body carried across the Stage at the right pace does not skate. The commands below move the character across the Stage and play that walk over the same frames. Select one character, put the Playhead over its block, and then:

- **Walk To Here:** with the character selected, right-click the spot on the Stage and choose **Walk To Here**. It is in the Stage's own menu on an empty spot, and in the content's menu when the spot is on scenery such as a backdrop. The character walks from where it stands at the Playhead to that spot, which is where its feet go, and then stands.
- **Walk In from Left** and **Walk In from Right**, in Content · **Walk** and in the character's right-click menu: from the Playhead the character walks in from off screen to where it stands now.
- **Walk Off Left** and **Walk Off Right**, in the same places: from the Playhead the character walks from where it stands to off screen.

![A looping demonstration: a girl walks in from the left edge of a park scene and stops at the middle.](img/demo-walk-in.webp)

The walk writes move keys for exactly that stretch, plus the walk action over the same frames, at a pace that suits the length of the character's leg. The character turns to face the way it goes. It is one undo step, and it plays once, with a notice that says how many seconds it walks. The character's own move keys inside that stretch are replaced.

- **Where to right-click.** A block under the pointer takes the right-click as its own, and opens that block's menu. A picture that covers the whole frame, such as the background of a starter scene, is such a block, so inside the frame the Stage's own menu opens only where nothing is drawn. Right-click in the dimmed backstage around the frame, or hide that track while you place the walk, or use the four Walk In and Walk Off commands, which need no spot.
- **Refused.** A walk that would run past the end of the character's block on the Timeline, or of the movie, is refused with a sentence that tells you to lengthen the block or the movie or start earlier. Putting the Playhead off the character's block, or asking it to walk to where it already stands, is refused too.

**On iPad.** Select the character, then touch and hold the spot on the Stage: the character that was selected when your finger went down is the one that walks. The four Walk In and Walk Off commands work as they do elsewhere.

### Your own actions

- **Save Action...** makes an action from the character's own keys across the loop range, or across the whole block when none is set. Type a name. It takes the Move and Bones keys inside the range, adds a key at each end where the picture is, and is marked Loop when every channel ends where it starts. The keys it came from stay plain keys.
- **Delete Action...** removes one of the character's own actions. Where it was applied, the keys stay as plain keys and the strip goes.

### .fmact files

An action is a small text file you can keep, share and open in another movie.

- **Export Action...** asks which action and saves `[name].fmact`. A starter action exports too.
- **Import Action...** on Content · Actions, **Import** (Ctrl+I) with a `.fmact` among the files, or a drop on the window adds the action to the selected character, one undo step for each file. With no character selected, it says "Select a character, then import the action onto it."
- A file over 1 MB, or one that is not an action, is refused ("That is not an action file."), and so is one made by a newer FormMorpheus. An action file holds Move and Bones keys and nothing else.

## Starter scenes

File · **New from Starter Scene...** shows ten original scenes as cards, each with a small picture and its number of props: Corner Street, Park, Kitchen, Classroom, Stage, Office, Castle Hall, Space Station, Beach and Living Room. Click a card to pick it and press **Create** to take it, or double-click a card to take it at once. A new movie opens, named Untitled Movie, 1920 by 1080 at 24 frames a second and ten seconds long.

To add a scene to the movie that is open, choose Content · Add · **Add Starter Scene to This Movie...**. The same chooser opens, and its button reads **Add to Movie**. The scene's backdrop and props go behind everything already in the movie, each picture on its own track, fitted to the movie's size, in one undo step. The floor guide is taken only when the movie has none, and the scene's camera is left out so nothing already there moves.

- Each layer is a picture on **its own track**, the background at the bottom and every prop above it, each as long as the movie, so you can move, hide or replace any of them.
- The scene's **camera** is set at frame 0 and shows on the camera lane like any key.
- A **floor guide** is a horizontal guide line across the Stage where feet rest. It is shown and snapped to like any guide (Stage Options · Guides, **Show guides**), it is never exported, and you can drag it or remove it.
- The starter files themselves are never changed.

The props and rooms are drawn to the starter characters' scale: a character at half size is about as tall as an adult, so a bench, a table, a desk and a doorway are the size they should be beside it, every prop stands on the floor, and each background has depth.

A starter character added to this movie from the Characters panel stands on the floor guide at half its size, and each one has its own spot so two never land on each other: the first at mid-frame, then to the right, to the left, further right and further left. Without a floor guide, and for a character from Mine, it keeps its size and height and takes the same spots across the frame. In a movie of another size than 1920 by 1080 that has a floor guide, a starter character stands on the floor at the scene's size too.

## My scenes

![The Scenes tab of the Build panel with My scenes at the top, a Save as Scene button, one saved scene, and the starter scenes below.](img/build-panel-scenes.webp)

A scene of your own is scenery you built in one movie and keep, to lay behind any other movie the way a starter scene is. It is not the same as the scenes of the scene strip: those cut one movie into stretches (see Scenes on the Timeline).

### Save as Scene

![The Save as Scene card with a name field, a list of the movie's tracks with ticks, and a Background color row.](img/save-as-scene.webp)

Choose Movie · **Save as Scene...**, or **Save as Scene...** at the top of the Scenes tab. It is greyed out until the movie has a block on some track. A card opens:

- **Name**: starts as the movie's name, or "My Scene" when the movie is still untitled, and is made free by adding a number ("My Scene 2") when it is taken.
- **The tracks**: every track that holds something, with its kind. Everything on a ticked track goes into the scene. Pictures, drawings, shapes and props start ticked; characters and sound start unticked, and you tick them if you want them.
- **Background color**: ticked when the movie's background is not white. It is kept as a track of its own.
- **Save Scene** is greyed out until a track or the background color is ticked and the name is not empty. When a scene of that name is already saved, a question offers **Replace** or **Keep Both**.

The scene keeps the movie's size and length, the floor guide if there is one, and a small picture of the movie at the Playhead for its tile. A link from a ticked block to something on a track you did not tick is cut.

### Use a scene of yours

In the Scenes tab, **My scenes** lists them, newest first, above the starter scenes. A click lays that scene behind everything in the open movie, in one undo step, **Add Scene**. A block that lasts the whole scene is stretched to the whole movie; the others keep their times and are cut at the movie's end. When the movie is another size, each track's blocks are scaled together to cover the frame, keeping their proportions. The floor guide is taken only when the movie has none.

- **Rename and delete.** The three dots on a tile, or a right-click on it, open **Rename...** and **Delete...**. Delete moves the scene to **Recently Deleted** on Home, where it can be restored for 30 days; a restore puts it back in My scenes.
- **Where they are kept.** Each scene is a `.fmo` file in the **Scenes** folder of your data folder (see The data folder), one file for each, and stays there after a restart. The engine serves them under `/api/scenes`. A scene is a copy: later changes in the movie it came from do not change it, and the scene is never changed when you lay it behind a movie.
- **The engine keeps them.** My scenes are read from and written through the engine, so when the engine is not running the tab says so instead of listing them.

**On iPad.** My scenes are kept in the **Scenes** folder of the FormMorpheus folder in the Files app, beside Characters. A deleted scene waits in Recently Deleted on Home by its name, and Restore puts it back in My scenes.

## Props

![The Props tab of the Build panel with a search box, the styles All, Flat, Outline and Stick, the eight categories and the first tiles.](img/build-panel-props.webp)

The **Props** tab of the Build panel (also Content · **Add Prop...**, which opens it with the search box ready) holds 49 ready-made objects: chairs, trees, street lamps, signs and more.

- **Styles**: **Flat** (flat color shapes), **Outline** (a hand-drawn outline) and **Stick** (thick simple lines). **All** shows every style.
- **Categories**: Furniture, Nature, City, Office, Food, History, Future and Signs, and **All**.
- **Search** matches a prop's name, its category and style, and a few words of its own: type "kitchen" to find the table and the chair.
- **Add one.** Click a tile. The prop is added at the Playhead on a new track at the top, in one undo step. It stands on the floor guide when the movie has one. A prop is one group of vector shapes, so it stays sharp at any zoom.
- **Move and resize.** A prop is an ordinary block: drag, scale, turn, key and hide it, and move its track to put it in front of or behind other things.

A prop that cannot be loaded says so in a notice and adds nothing.

## Scene effects and layer effects

![The Effects tab of the Build panel with Snow listed under In this movie with its Strength slider, and the Weather and Particles tiles below, beside a park scene with snow falling.](img/build-panel-effects.webp)

The **Effects** tab of the Build panel has two large buttons at its top: **Movie FX**, the scene effects below, and **Layer FX**, the effects for one layer or block. The tab keeps the last one you chose.

A scene effect is weather, particles or light drawn over the whole frame: choose Movie · **Scene Effects**, or open **Movie FX** in the **Effects** tab of the Build panel.

**Layer FX** lists every effect Add Effect lists, in the same groups, each as a card with a picture of the effect on a small scene. It needs no right-click, so it suits a tablet. Choose Content · **Layer Effects...** to open it.

- Pick a layer or block on the Timeline or the Stage. The top of the list names what the effects will go on; with nothing picked it says what to pick.
- Tap a card, or its **Add** button, to add the effect at the Playhead. That is one undo step. Warp, Distort, Mesh and Bones open their card and Stage handles; Bones adds its lane with the first pose.
- A card the block already has reads **Added**. **Open** (or a tap on the card) opens its settings on the Action menu card, and **Remove** takes it off with its keys.
- An effect goes on what is picked: a whole group, a group inside it, or one of its layers. The top of the list has its name as the Layers panel shows it.
- Bones go on one whole block, not on a part picked inside a group, and Warp, Distort and Mesh need a picture, so an adjustment layer cannot take them; their cards are dimmed and say why. A sound takes no layer effects.

![A looping demonstration: snow falling over a park scene.](img/demo-snow.webp)

- **Weather**: Rain, Snow, Fog and Blowing Leaves.
- **Particles**: Dust, Confetti, Fireflies and Bubbles.
- **Light**: Sun Rays, Sunset Glow, Night, Spotlight and Lightning.

Click a tile to lay that effect over the whole movie. A notice says it is over the whole movie and that its strength, start and end are under Effects. The **In this movie** list at the top of the tab shows each effect with:

- **Strength**, a slider from 0 to 100 percent. Each effect starts at 60 percent, or 70 percent for Night, Spotlight and Lightning.
- **From the Playhead**, which starts the effect at the Playhead (and runs it to the end of the movie when the Playhead is already past its end), and **To the Playhead**, which ends it there. The card names the stretch it covers, which is "The whole movie" at first.
- **Remove**, the bin at the card's corner.

Each change is one undo step. You can lay several effects at once, for example Night with Fireflies. Movie · Scene Effects also has **Remove All Scene Effects**, which takes them all out in one step.

- **Where it is drawn.** Over the content and under the subtitles, on the Stage and through the same drawing that every export uses. It lies outside the camera, so a camera move does not shift it. It stays visible while you drag content on the Stage.
- **Scenes.** An effect moves, copies and deletes with the scene it is in (see Scenes on the Timeline).
- **Saved in the movie.** The effects are saved in the `.fmo`. A scene of yours does not keep them.

## Working with a vector app

A character can leave FormMorpheus as an SVG, be changed in a vector app such as FormPath, and come back with its animation. The vector app is only another program: FormMorpheus never starts or controls it.

### Send a character out

Select a character and choose File · Round Trips · **Character as SVG for Vector App...**.

- In the desktop app a folder dialog opens first. The file is written there, named after the character, and never replaces another file ("Name 2" when the name is taken). The character is then **linked** to the file, and the notice says so. Cancel in the dialog exports nothing.
- Elsewhere (in a browser, and on iPad) the file is downloaded or shared and the character is not linked; use Update from Source... when you bring it back.

The SVG has one `<g id="part name">` for each part, at the movie's size, with the art at rest. The parts are listed back to front exactly as the Stage draws them, so what is behind stays behind when the file is opened in a vector app. A part nests inside the group of the part it hangs from where that keeps the order; a part drawn far below its parent, hair behind the head for example, is written where it is drawn and names its parent in `data-fm-parent`. A part hidden in the movie is written hidden (`display:none`) and holds no other part. Shapes are written as paths, pictures as embedded PNG, and each part has a small magenta circle that marks its pivot (`pivot-` and the part's name); FormMorpheus removes it again when the file comes back. Text, video and sound parts are written as empty groups with their pivot, so their names survive, and the notice names them. Moves and keys are not written: they stay in FormMorpheus. Stroke alignment inside or outside, and trim path, have no form in SVG, so the stroke is centered and the outline whole.

In the vector app, change the art, keep **one group per part** and keep each part's name, then save the file where it is. You can hide a part or a shape there; it comes back hidden, and the file's paint order is kept.

### The source link and Update from Source...

A linked character follows its SVG file in the desktop app, and only when this computer made the link: by Character as SVG for Vector App..., by Update from Source... or Relink Source... with the file you chose, or by opening the SVG through the desktop app. A link that came in a movie, a saved character, a paste, a `.fmo` file or from an agent was made on another computer, so it is never followed by itself. Once for each movie in a session, a notice says "[file] was linked on another computer: choose Relink Source... to follow it." Choose **Relink Source...** and pick the file once, and from then on it is followed as usual. In a browser, links are never followed; Update from Source... still reads a file you pick.

While the FormMorpheus window has focus, it looks at the file about every two seconds, and at once when you come back to the window. When the file has changed, the character is read again as one undo step named **Update from Source**, and a notice says "Updated from [file]." with the names of any new or missing parts.

Parts are matched by name:

- **A part that is in both** takes the new art and the new pivot. It keeps its keys, parent, bones, move and turn, opacity, blend mode, timing and name, and the character keeps its actions and strips. A part that is a Flipbook, such as a mouth chart you drew in FormMorpheus, keeps its drawings.
- **A part that is new** in the file is added on top, on its own inner track, parented as the file says.
- **A part that is gone** from the file stays. It gets the red highlight, and when it is selected the status bar adds "Not in the source file". A highlight you gave the part yourself is kept while it is missing, and is put back when the part comes back; a part you highlighted another way while it was missing keeps that.
- **A part that comes back** to the file loses the red mark, since the red was only a sign that it was missing.
- **A hidden part** follows the file when the file changed it: a part you hid in the vector app arrives hidden, and is shown again when the file shows it. A part you hid in FormMorpheus stays as you set it, unless the file's own setting for that part changed since the file was last read.
- A part on a locked track refuses the update: "A part of this character is on a locked track. Unlock it, then update again."

An undo of an update is not put back by the next look at the file. Save the file again, choose Update from Source..., or Redo, to bring it back. If the file cannot be found, a notice says "Source file not found" once and the link is kept, so it is picked up when the file is back. Only SVG files up to 20 MB that are plain files, not links to other files, are read.

### The character's menu

On a selected character, the block's menu has:

- **Update from Source...** reads the character again from an SVG. In the desktop app it opens the system file dialog at the linked file and links the one you choose; elsewhere you pick the file and the link stays as it was.
- **Unlink Source** stops the character following its file (desktop). It is one undo step.
- **Relink Source...** links the character to an SVG file and reads it in one step (desktop app).

An SVG that the desktop app is handed by its path (Open With, or the command line) is linked when it opens. An SVG from Import or a drop has no path, so link it with Relink Source....

### On iPad

The iPad has no automatic check and no Unlink Source or Relink Source...: choose **Update from Source...** and pick the file again from Files. An SVG and a `.fmact` file both open from the Files app (a movie must be open first). The Characters library is the **Characters** folder beside your movies in the Files app (it is not kept in iCloud Drive). See "On iPad" in New in 0.18.0.

## Importing media

Use Import (Ctrl+I) or drop files on the window.

| Kind | Formats | Notes |
|---|---|---|
| Video | MP4, MOV, WebM and what the window can decode | frame-accurate; on the desktop, a video the window cannot decode (ProRes, some HEVC) is converted by ffmpeg, and without ffmpeg it is refused with the reason |
| Sound | WAV, MP3, AAC, FLAC, Ogg and Opus where decodable | waveform on the block |
| Pictures | PNG, JPEG, WebP, AVIF, BMP | placed as a picture block |
| SVG | SVG | opens as a character with a part for each group (see Characters) |
| Actions | `.fmact` | added to the selected character (see Actions) |
| Animated GIF | GIF | becomes a Flipbook, holds taken from the frame delays |
| TIFF | TIFF | decoded by the app itself |
| Fonts | TTF, OTF, WOFF, WOFF2 | ready in the Text card |
| Movies | `.fmo` | opens the movie |

Video blocks show a filmstrip. Sound shows its waveform. Choose **Separate audio and video** on a video block to split the sound onto its own block. **Volume** is on the block's menu, and a Volume lane lets you key it.

Sound is the clock during playback, so picture and sound stay together. A sound can sit a frame or two behind the Playhead readout because of the speaker delay.

### Tahoma2D and OpenToonz projects

Choose File · **Import Tahoma2D or OpenToonz Project...** and pick the project folder, the one with the `scenes` and `drawings` folders in it, or a `.zip` of it. You can also drop the folder or the `.zip` on the window. A scene file (`.tnz`) on its own does not hold its drawings, so pick the folder.

A list shows the scenes found. Each one you tick becomes a movie in your library, and the scenes of one project go in a stack of their own. The project's own files are only read.

| In the project | Here |
|---|---|
| Vector levels (`.pli`) | Vector drawings, one for each drawing of the level, with their lines, line widths and fills. The palette's colors become the drawing's swatches |
| Smart Raster levels (`.tlv`), pictures and numbered pictures | Drawings and Flipbooks |
| Columns, their names, visibility and opacity | layers |
| Sub-scenes | groups |
| Pegbars and columns linked to others | parent links; a pegbar is a group with nothing in it, which carries its motion |
| Position, rotation, scale and shear keys, motion paths, depth (Z) | Move keys. A path, a depth or a cycle is written out frame by frame |
| Camera size and moves | movie size and camera keys |
| Masks, folders, held cells, stop cells and loops of Tahoma2D | masks, folders and the same timing |
| Blend and blur effects of a column | blend mode and Blur |
| Sound columns | sound blocks |

When it is done, the card lists what could not come along: files that are not in the folder, other effects by name, Plastic mesh deformation, and textures or special brushes, which are drawn in their main color. The scene's background color comes in as the movie's; for a see-through one, turn on the transparent background in Movie Settings.

### Coming from another animation app

- **Layered artwork** in a `.procreate` file opens as a Drawing with its layers, blend modes and groups.
- **A movie project from another app** cannot be opened: its file format is not public, so its timeline, keyframes and drawings cannot be read. Bring the movie over as what that app exports instead:
  - a **video** (MP4 or MOV, in H.264, HEVC or ProRes). Transparency is kept when the video has it. On the desktop, HEVC and ProRes that the window cannot play are converted by ffmpeg (see Engine formats).
  - a folder of **numbered PNG frames**, which becomes one Flipbook at the frame rate you choose.
  - an **animated GIF**, which becomes a Flipbook with its holds.
- Fonts and sound files come over as they are.

**From a scene-based animation app.** These apps keep a scene, its characters and its scenery inside their own project, which cannot be opened here. Export the movie from that app instead, as an **MP4 or WebM video** (a WebM in VP9 keeps its transparency), as an **animated GIF** (it becomes a Flipbook with its holds) or as **numbered PNG frames** (drop the folder and it becomes one Flipbook). Art you drew yourself opens directly: a **PNG** opens as a picture, a **PSD** opens as a Drawing with its layers, and an **SVG** opens as a character with a part for each group (see Characters). The characters and scenery that belong to the other app cannot be brought over: only what you drew yourself and the movie it exports.

## AI Voice

![The AI Voice card on its Offline tab, with the built-in voice not yet set up, a sentence typed into What to say and the Speak button below.](img/ai-voice-card.webp)

Type what to say, choose a voice and press **Speak**: the spoken sound lands on the Timeline at the Playhead, on a sound track, like any sound. Fades, pan, Lip-sync and export all work on it. Open the card from Content · Add · **AI Voice...**, or from More in the Create card, next to **Record sound...**. It has two tabs, **Offline** and **Online**.

### The built-in voice

On the **Offline** tab, **Voice from** · **Built-in voice** is Kokoro. It runs on this computer, with no account and no internet once it is set up.

- **Set up once.** Press the setup button in the card. FormMorpheus makes the voice its own runtime, which needs Python 3.10 to 3.13 on your computer, and downloads the voice model, about 340 MB, checking the download before it is used: about 500 MB in all. The card shows the step it is on and can cancel it. When no suitable Python is found, the card says so and nothing is installed.
- **A dropped connection.** The download tries again by itself and carries on from where it stopped. If it still cannot finish, press the setup button again later: what was already downloaded is kept, so it carries on rather than starting over.
- **Voices and speed.** There are 54 voices. American and British English are listed first. **Speed** goes from 0.5 to 2.
- **Kept in.** The card shows the folder the voice is kept in, how much room it takes and how much is free on that drive, before setup and after it. **Show folder** opens it. **Change folder...** (in the desktop app) picks another folder, on another drive if you like; what is already set up moves there, and nothing moves when that drive has too little room. **Use the default folder** brings it back.
- **Remove.** **Remove the built-in voice** takes the runtime and the model away again, including what a setup that did not finish left behind. Set it up again for a fresh install.
- **When Speak cannot run yet**, the line under it says why: a movie to open, text to type, the setup to finish, a key to save on the Online tab, or a voice app's address to give.

### A voice app on this computer (your own cloned voice)

On the **Offline** tab, **Voice from** · **Voice app on this computer** speaks through any voice app on this computer that answers the common speech API. This is how a cloned voice is used.

1. Clone the voice in that app, and start the app.
2. In the card, set its address. The default is `http://127.0.0.1:8080`. Only an address on this computer is accepted (`127.0.0.1`, `localhost` or `[::1]`).
3. Press **Check**. The card asks the app which models and voices it has.
4. Pick its model and voice, then **Speak**.

### An online voice

On the **Online** tab, an online voice (ElevenLabs) speaks with your own key. The key is kept in the system keychain, never in the settings file, and can be cleared again. The text can be up to 2000 characters. Your text is sent to that service only when you press **Speak** on this tab; nothing is sent on the Offline tab.

**On iPad.** AI Voice is there too. The **Online** tab works as above, with your own key kept in the iPad's Keychain. The built-in voice needs a computer, so the Offline tab says so; use **Voice app** with the address of a speech server on a computer on the same network, such as `http://192.168.1.20:8080` or `http://my-computer.local:8080`. Only an address on your own network is accepted, and the iPad asks once to allow access to the local network.

**On Android.** The **Online** tab works as above, with your own key kept on the device. The built-in voice needs a computer, so the Offline tab offers a voice app only, one that runs on the same device, in Termux for example. Start it first; only an address on this device is accepted.

### Where the voice files are

The built-in voice lives in the **voice** folder of your data folder unless you chose another folder for it in the card: its runtime in `runtime`, its model in `models` and the listening model in `listen`. On Windows the data folder is `%APPDATA%\formmorpheus`, so the voice is in `%APPDATA%\formmorpheus\voice` until you move it. The data folder is the one that holds the settings file: Preferences · General shows the settings and library folders, and `FORMMORPHEUS_DATA_DIR` moves it. A sound you have just spoken waits in `voice/out` until the window has placed it, and is removed within the hour if it never was. The sound you placed is part of the movie and is saved in the `.fmo` like any other sound.

### Subtitles and lip-sync

- **Lip-sync works today.** Choose **Lip-sync from Sound...** on the spoken sound's block and the mouth of a character takes its shape (see Lip-sync onto a character's mouth under Characters).
- **Subtitles come with the voice.** Each spoken sound remembers its words and the timing of each sentence inside the movie file, and an AI voice adds its subtitles by itself when it speaks. See Subtitles.

## Subtitles

![The Subtitles card with Show subtitles in the video ticked and one line, and the line "Welcome to the park." drawn on the Stage over a park scene.](img/subtitles-card.webp)

Subtitles are words drawn over the picture, on the Stage and in every export. Open the card from Content · Add · **Subtitles...**, or from More in the Create card. All the lines share one look. Every change you make in the card is one undo step.

### Show them in the video

Tick **Show subtitles in the video**. The line that covers the Playhead is drawn on the Stage, and every export carries the lines too, over the finished picture and after the camera, so a camera move never shifts them. Untick it and nothing is drawn, but the lines stay in the movie. They are saved in the `.fmo`.

### The look

One look serves all the lines:

- **Font**: the bundled fonts, the fonts you added and the fonts of the system.
- **Size**: from 2 to 15 percent of the movie's height. The default is 5.
- **Position**: **Top**, **Middle** or **Bottom**. Top and Bottom keep the words a little way in from the edge.
- **Text color**.
- **Dark band behind the words**: a dark rounded band behind each line. Without it the words get a dark outline, so they read on any picture.

Long lines wrap to fit inside the movie, to at most three lines.

### Lines from an AI voice

An AI voice adds its subtitles by itself when it speaks, one line for each sentence, timed to the sound's block on the Timeline. If you trim, move or change the speed of the block afterwards, press **From AI voices** to make the lines again for every sound an AI voice spoke earlier. Lines made again for a sound take the place of the lines it made before. Lines you typed or imported stay.

### Lines from a recording or a sound file

1. Select the block of the recording or the sound file on the Timeline. A video with sound works too.
2. Open the card and press **Subtitles from this sound**. Pick the **Language** first, or leave it on Detect.
3. The lines land in the card, timed to the block.

Listening runs on this computer. It uses the built-in voice's runtime, and its own model, Whisper base, which is a one-time download of about 80 MB that you start from the card with **Download the listening model**. The card shows the progress and can cancel it. Nothing you record or import is sent anywhere. Because it uses the built-in voice's runtime, set the built-in voice up first, in the AI Voice card; until then the card says so.

The model is kept in the built-in voice's folder, in `listen`, beside the built-in voice's own model, and moves with it when that folder is changed in the AI Voice card. A sound of up to about two hours can be listened to in one go: split a longer block and listen to each part.

**On iPad.** Listening uses the iPad's own speech recognition, on the iPad only, so there is no model to download and nothing is sent to a network. The iPad asks for permission to use speech recognition the first time; if you refused it, the card says to allow it in the Settings app. A language the iPad cannot recognize on the device is refused. Cancelling from the card does not stop a listen that is already running; it ends by itself.

**On Android** making lines from a sound needs a computer, so the card does not offer it. Type the lines, take them from AI voices, or import a .srt or .vtt file.

### Editing lines

Each line is a row with its **start** and **end** in seconds (type `12.5` or `1:02.5`) and its words. Change a field and press Enter, or leave it, to keep the change. The start stays before the end. The play button on a row moves the Playhead to the line, and the line under the Playhead is marked while you play.

- **Add line at the playhead** adds a two-second line there with its words ready to type over.
- The bin button on a row deletes that line.

### Subtitle files (.srt and .vtt)

- **Import .srt or .vtt...** reads a subtitle file of either kind. When the movie already has lines, the card asks whether to replace them or add the file's lines to them.
- **Export .srt** and **Export .vtt** write the lines, with their times in seconds, to a file named after the movie.

## Text

Add Text from Create. Type the words, and the Text card opens: **font** (the bundled fonts and any you imported), **size**, **weight**, **color** and **alignment**. Double-click the block to edit again. Each change is one undo step.

## Generate with Comfy

Generate sends pictures from your movie to a Comfy server and brings the result back as video blocks on the Timeline. It is for the desktop only: on iPad the command and the Preferences section are not there. FormMorpheus does not run the generation itself. The Comfy server does the work, so it needs Comfy-FormBridge-Suite installed in the server's `custom_nodes` folder, the models its workflows use, and some patience on a computer without a graphics card.

### Connect to a server

1. Open Preferences (Ctrl+,) and choose **Comfy**. Type the server's address in **Comfy server address**. The default is `http://127.0.0.1:8188`, a Comfy server on this computer. The `FORMMORPHEUS_COMFY_URL` variable, when you set it, wins over the saved address.
2. Press **Test**. The card says **Connected** with the address, or says in a sentence what is wrong: the server could not be reached, Comfy-FormBridge-Suite is not installed, or the server is too old and needs a newer version.
3. A server that asks for a sign-in key takes it in **Sign-in key**. **Save key** keeps it in this computer's keychain, never in the settings file, and it is sent only to that server. **Forget key** removes it. A computer with no keychain FormMorpheus can use says so and keeps no key.

### Make something

Open the card from Create · **Generate with Comfy...**. Pick a **Mode**, select what it needs on the Timeline, and press **Generate**. The card tells you in a sentence what to select until the selection fits, and says when the Comfy server has no workflow for the mode or is not ready for it.

| Mode | Select | What you get |
|---|---|---|
| **Fluid shot from flipbook keyframes** | a Flipbook whose frames are the painted keyframes | a video that moves through your keyframes |
| **Animate a drawing** | a Drawing, a Flipbook or a picture | a video that brings it to life |
| **Erase on a video** | a video block, and a Drawing above it painted over the first frame | the video with the painted area taken out |
| **Add to a video** | a video block, and a Drawing above it painted over the first frame | the video with what you painted added |
| **Relight a video** | a video block, and a Drawing above it painted over the first frame | the video lit the way you painted |
| **Matte** | a video block | a matte of the subject |
| **Upscale** | a video block | the video at a larger size |

The painted area of the Drawing above the video is what the server is told to change. Keyframes of a Flipbook snap to every eighth frame within the block.

While it works, **Progress** shows the place in the queue, then a bar with Step of steps and a preview picture, and **Cancel** stops the job. When it is done the results are placed as one undo step: a new video block on a new track at the start of the source block, a mask on its own track when the mode makes one, and a note of where it came from kept with the video. The seed used is shown, and **Retry with another seed** runs the same job again for a different result. A caption or prompt result adds its words to the prompt box instead.

**Not ready.** When the server lacks something, the card lists it in plain words: a missing node pack, missing nodes, or a missing model with its size and the folder to put it in, and a reminder to accept a model's terms at its source first when it needs that. Generate stays off until the server has everything.

### Where it keeps things

Results received wait in `comfy-` folders inside the **Jobs** folder of the data folder until the window has placed them, and the engine removes them after they have been idle for 30 minutes. The results you placed are part of the movie and are saved in the `.fmo` like any video, with their origin.

## Export

![The Export card on its Quick share tab, with the Save to row under the tabs and the tiles for video, animated GIF, frames, sprite sheet and movie file.](img/export-card.webp)

Open Export with Ctrl+E (File · Export). The dialog has **Quick share** tiles and **Advanced** options.

- **Quick share**: MP4 video, Animated GIF, PNG frames, Current frame, Movie file (.fmo).
- **Advanced**: movie size, 720p, 1080p, 4K, square or custom aspect-locked size; the whole movie or In and Out; one shot or ping pong; include sound; transparent background; quality from Low to Very high.

### Formats

| Format | What you get |
|---|---|
| MP4 video | H.264; sound as AAC where the browser can encode it, otherwise Opus with a warning |
| WebM video | VP9, with transparency if you ask for it |
| MOV video | the QuickTime container |
| HEVC as MOV or MP4 | made by the engine (see Engine formats) |
| Animated GIF | its own palette of 2 to 256 colors, Floyd-Steinberg or ordered dither, loop forever or not, exact or even frame timing, an alpha threshold, and an optional custom palette |
| PNG, JPG or WebP frames | one picture per frame, in a zip |
| PNG still | the current frame |
| Movie file | a `.fmo` to keep editing later |

### Engine formats

ProRes, ProRes 4444 (with alpha) and HEVC (in an MP4 or a MOV) cannot be encoded by the browser. The desktop engine makes them with **ffmpeg**, which it runs as a separate program. When there is no ffmpeg on your computer, those formats are listed as unavailable and the Export dialog says: "ProRes and HEVC need ffmpeg, which is not on this computer. Get it in Preferences, Video Tools." Click that notice, or open **Preferences, Video Tools**, and choose **Download ffmpeg**. It downloads ffmpeg 7.1.5 (about 12 MB) from the formai-binaries releases on GitHub into FormMorpheus's data folder, and every file is checked against its recorded SHA-256 before it is used. Its licence is LGPL-2.1-or-later. It is a separate program that FormMorpheus runs, not a part of FormMorpheus, and **Remove** takes it away again. That build makes ProRes, and HEVC where the computer has a hardware encoder FormMorpheus can use (on Windows, only some graphics cards); it has no MP3 or H.264 encoder. An ffmpeg you installed yourself is always used first, so for MP3, or HEVC on a computer without such an encoder, install your own. When you choose MP3 in Export sound and no ffmpeg with an MP3 encoder is found, the dialog says: "MP3 needs an ffmpeg with an MP3 encoder, which is not on this computer. The downloadable build has none, so install your own. See Preferences, Video Tools." Video Tools shows which ffmpeg is used and what it can encode. Nothing needs restarting. The window renders each frame, the engine encodes them, and the result appears on the Exports page.

### Where exports go

A **Save to** row under the Export card's tabs says where the next export goes.

- **This browser's download folder** is where an export goes until you choose otherwise.
- **Choose...** picks a folder, and exports go there. A file is never overwritten: when the name is taken, the new one becomes "name 2".
- **Ask every time** shows a save dialog for each export.
- **Forget folder** goes back to the download folder.
- In the desktop app, with no folder chosen, the row says exports are kept in the Exports folder of your data folder.
- On Android and the iPad the system asks where to save each file, so the row has no buttons. See Where your files are on Android and the iPad.

Where a browser or system has no folder chooser, the row says the browser's download folder is used and shows no buttons. The old Advanced checkbox "Choose a folder to save to" is this row now.

Every export is also kept in the engine's **Exports**, in the data folder, never overwritten (a second export of the same name sits beside the first). While an export runs you can cancel. Close the movie only after it ends.

## Home

![The Home screen, Theater, with its list on the left and the movie library as thumbnails.](img/home-theater.webp)

Theater is the name of the Home screen, where your movies are kept. FormMorpheus opens on its Start page, with a new movie, Open, your recent movies and the examples; **Movies** in the panel is the wall of all your movies. The Theater button in the Timeline bar (a back chevron, named "Theater: back to your movies") takes you back to it from the movie you are working on, after saving it to the library. You can also open it with Shift+Ctrl+H or View · Theater. The panel at the left can be as wide as you like: drag its edge (double-click puts the width back, and the arrow keys move it when the edge has the focus). The small arrow on the edge hides the panel, and the arrow at the window's side brings it back. Both are remembered. At its foot are Back to Movie, the library and cloud folders, Help and Preferences, and **Agents** opens the settings that connect Claude Code and the others. The panel lists:

- **Start**: New movie, New flipbook, Open, and a short guide.
- **Recent**: the movies you opened lately.
- **Movies**: the whole library, as thumbnails or a list, with a filter box and sorting. Rename, duplicate and delete are on each item.
- **Exports**: everything you exported. Open, save a copy or delete.
- **Recently Deleted**: deleted movies, characters, scenes and exports stay here for 30 days. A character is marked with the person glyph, and restoring it puts it back in Characters; restoring a scene puts it back in My scenes. A movie and a character of the same name, deleted at the same moment, each keep their own place, and each restores as what it is. Restore one, delete it for good, or empty the list. Items past 30 days are swept away. If a name is taken, the restore gets a new one such as "name 2" and a notice tells you. The movie that is open cannot be deleted from Home: close it first.
- **Preferences** and **Help** at the foot.

## Preferences

Open with Ctrl+, (File or Edit menu). The pages:

- **General**: show Home at launch and when the last movie closes, What's New, Autosave, the settings and library folders (on Android and the iPad a sentence that says where your files are), Add to the applications menu (only in the Linux AppImage), and Reset All Preferences.
- **Interface**: theme (the Form family's 26 themes, then 13 more looks, light and dark, or match the system; FORM-DARK is the first), accent color and intensity, language, text size, interface size (75% to 150%, or your own from 50% to 200%, also in View · Interface Size), animations, notice time. Text on the accent color turns black or white, whichever reads better.
- **Timeline**: undo steps, scrub speed (Precise, Medium or Fast, which also sets how fast scrubbing the frame strip moves), two and three-finger tap for undo and redo, and ask before deleting.
- **Pen and Tablet**: the test pad, the pressure curve and what the pen's eraser end and buttons do (see Pen tablets).
- **Video Tools** (desktop only): which ffmpeg FormMorpheus uses and what it can encode, and Download ffmpeg and Remove for the family's build (see Engine formats).
- **Comfy** (desktop only): the Comfy server's address, Test, and the sign-in key (see Generate with Comfy).
- **Agents** (desktop only): whether outside agents may work on your movies, the address and command that connect a client, and a button that opens the terminal panel (see Agents).
- **Interface** (GPU): **GPU compositing** draws the Stage and exports on the graphics card. It is on when the card is faster and gives the same picture as the processor, and otherwise the processor does the work. Open the app with `?gpu=force` at the end of the address to skip the speed test.

### The data folder

FormMorpheus keeps what is yours in one **data folder**: the settings file, **Characters** (what you saved with Save to Characters), **Scenes** (what you saved with Save as Scene, one `.fmo` file each), **Exports**, **Recently Deleted**, **Brushes**, the **voice** folder and the movie library (in its **Library** folder, unless you chose another). It is not the folder you installed the app in. An update replaces the install folder, so your work is kept apart in a folder of your user account, where an update and a reinstall leave it alone.

Unless you move it, the data folder is named `formmorpheus` and sits here, for the installed app and for a source run (`./formmorpheus`) alike:

- **Windows**: `C:\Users\your name\AppData\Roaming\formmorpheus` (the `%APPDATA%` folder; AppData is hidden in Explorer, so paste the path into its address bar).
- **macOS**: `~/Library/Application Support/formmorpheus`. In Finder, choose Go · Go to Folder and paste it.
- **Linux**: `~/.local/share/formmorpheus`, or `formmorpheus` inside the folder `XDG_DATA_HOME` names when that is set.

Three things move it. The `FORMMORPHEUS_DATA_DIR` variable names another folder. A portable copy, started with `FORMMORPHEUS_PORTABLE=1` (or `--portable` on the desktop app), or an installed app with a file named `portable` or `portable.txt` beside it, keeps it in a `FormmorpheusData` folder beside the program. And the desktop app takes `--user-data-dir` and a folder.

To see where yours is, open Preferences · General: **Settings folder** shows the data folder, and **Library folder** shows where the movies are. Both are read-only text boxes with no open button, so select the path, copy it and paste it into your file manager. No command opens the data folder itself.

### Where your files are on Android and the iPad

**On Android** your movies, characters, scenes, brushes and preferences are in the app's own folder. Android keeps that folder private for every app, so a file manager cannot show it. That is normal: nothing is missing and there is no permission to turn on.

- A file you save, export or share leaves through Android's save sheet. Choose the folder and the name there: Downloads, Documents, an SD card or a cloud drive. FormMorpheus asks for no permission to do it; your choice in the sheet is the permission.
- FormMorpheus says a file is saved once it is there, with the name it got. Close the sheet and nothing is saved. When the place refuses the file, a message says so.
- Every export is also kept in the app, under **Exports** on Home.
- To take movies out, pick them on Home and choose **Save to Files...** (Android asks once for each movie), or use File, **Share Movie File** for the open one.
- Uninstalling FormMorpheus deletes its folder and everything in it. Keep a copy of a movie that matters somewhere else.

**On the iPad** your files are in the **Files** app, under **On My iPad**, **FormMorpheus**: movies in Library, and Characters, Scenes, Brushes, Fonts and Exports beside it. With iCloud Drive chosen on Home, the movies are in iCloud Drive, FormMorpheus. When you save or export, the iPad asks where the file goes, and a copy of an export stays in Exports.

## Languages

The interface comes in 29 languages besides English: Spanish (and Mexican), Brazilian Portuguese, French (and Canadian), German, Italian, Dutch, Danish, Finnish, Norwegian, Swedish, Russian, Polish, Czech, Hungarian, Ukrainian, Turkish, Greek, Serbian (Latin), Simplified and Traditional Chinese, Japanese, Korean, Indonesian, Thai, Vietnamese, Arabic and Hindi. Pick one in Preferences · Interface · Language. Arabic switches the window to right to left. Names you give movies, layers and tracks stay as you wrote them. This manual is in English.

## Crash recovery

FormMorpheus keeps a recovery copy of the open movie while you work. Each window keeps its own copy and marks it alive every minute. After a crash, the next start offers only the copies of windows that stopped, never one that is still open in another window. Choose to restore it, or discard it. If a movie cannot be recovered, the app says so and keeps the copy for the next start. Edit · Restore Last Recovery Point is a different thing: it returns to an automatic point saved when you made a new edit after three or more undos. Edit · Recovery Points... lists every kept point (the last three, saved inside the movie) and restores any of them; Undo takes the restore back.

## Pen tablets

Any drawing tablet whose driver passes pen pressure to apps works in Draw and Paint: pressure, tilt, twist, the eraser end and the barrel buttons. Preferences · Pen and Tablet has a test pad that shows the live pressure, tilt, twist and rate your pen sends, a pressure curve (Soft, Normal, Firm, Linear or drag your own points), minimum and maximum pressure, smoothing, whether tilt shapes the brush, what the eraser end and each barrel button do (eyedropper, right-click menu, undo, pan, cycle tool or nothing), and palm rejection: while the pen is near the screen, fingers only pan and zoom. Save for this pen keeps the settings for that pen. If strokes show no pressure, the page says so: on Windows turn on Windows Ink in your tablet driver's settings, on macOS install your tablet's driver, and on Linux the system view may not pass pressure through.

## Pen Link: a tablet as a drawing tablet

Edit · Pen Link... turns a tablet with a pen and a web browser (an iPad, for example) into a pressure-sensitive drawing tablet for FormMorpheus over your local network. Turn it on, open the address it shows in the tablet's browser, and type the six-digit code (it lasts two minutes and allows five tries). The tablet shows your canvas and draws on it with the pen's pressure and tilt; its toolbar switches brush and eraser, undoes and redoes, and sets size and opacity. One tablet pairs at a time. Pen Link is off until you turn it on, it listens on your network only while it is on, and it serves nothing but its own page: the rest of FormMorpheus stays private to your computer. The connection is not encrypted, so use it on a network you trust.

## Brush files

Drop a brush file on the brush library, or use its import button, to see what is inside before it lands: a tree of the file's folders with a stroke preview of every brush. Untick what you do not want, choose a new library or the current one, and Import. Brush files with presets (.abr) bring their settings along, not just the tip picture: size, hardness, angle, roundness, spacing, size and angle jitter and what drives them (pressure, tilt, fade, direction), scatter and count, the texture from the file's patterns, color jitter, opacity and flow by pressure, noise and wet edges. A badge marks brushes with settings the brush engine can only approximate; its tooltip lists them. Tips only imports just the tip pictures.

## Agents

An outside agent is a program on your computer, such as Claude Code, Codex, OpenCode, Grok Build, Cursor or Antigravity, that works on your movies through MCP. FormMorpheus has an MCP server for them, and a terminal panel that can run these programs beside the Stage and the Timeline. Agents are for the desktop: on iPad there is no terminal panel and no Agents page in Preferences. On Android the terminal panel has the Assistant, Termux agents and Ollama instead (see FormMorpheus on Android).

### What an agent can do

- **Reads** run at once: the version, the library folder and what your ffmpeg can encode (`get_context`), the movie list (`list_movies`), one movie's size, frame rate, length, tracks and content (`get_movie`), a movie's poster and preview (`get_movie_picture`), the saved characters in your Characters library (`list_characters`), which voices are ready on this computer and what each can speak with (`list_voices`), a movie's subtitles with their look and each line's start and end in seconds and frames (`list_subtitles`), and the other commands (`list_commands`). `run_command` also reads Recently Deleted, the Exports folder, stacks, fonts and the encoders your ffmpeg has.
- **Changes to the library** are made by `manage_movie`: create an empty movie, rename, duplicate, delete and restore. Delete moves a movie to Recently Deleted and never erases it. `run_command` also sets a movie's tags and its stack.
- **Seven always ask first**: `export_movie` makes a file in the Exports folder, `import_file` brings a picture, video, sound or font file into a movie and saves it, `add_character` puts a copy of a saved character into a movie at the Playhead (or a frame the agent names), as Add to Movie in the Characters panel does, and saves the movie, and `add_voice` speaks a line with the built-in voice, a voice app on this computer or an online voice and puts the sound on the movie's Timeline at the Playhead (or a frame the agent names), as AI Voice does, and saves the movie, and `set_subtitles` changes a movie's subtitles (lines in seconds or the text of a .srt or .vtt file, replacing or adding to the lines, making lines from AI voices, showing or hiding them and their look), as the Subtitles card does, and saves the movie, and `transform_content` sets one content's place, Scale X and Y, Skew X and Y and turn, as the Stage handles and Properties do, either as Move keys at a frame or as its unkeyed place, and saves the movie (`get_movie` lists each content's id and current values), and `retime_keys` stretches or squeezes one content's keys in time, as an Alt-drag of picked keys does, to a percent of their span or to a number of frames, holding the first or the last key, and saves the movie (`get_movie` lists each content's key frames per lane). All seven need the FormMorpheus window open. You approve each one in it, and the window opens that movie to carry it out (`add_character`, `add_voice` and `set_subtitles` use the movie already open when the agent names none).
- **Comfy**: `comfy_status` reads whether your Comfy server can be reached and is ready (it shows only whether a sign-in key is saved, never the key), `comfy_workflows` lists what the server can make and what it is missing, and `comfy_job` follows one job. `comfy_generate` always asks first: with your yes, the window sends the blocks selected on its Timeline to the Comfy server for a mode (fluid, animate, erase, add, relight, matte or upscale), waits for the job, places the results on new tracks and saves the movie. It waits up to 90 seconds for your answer and 30 minutes for the work, and it does not ask when the server cannot do the job anyway.

Agents work only on FormMorpheus's own data: your movie library, your Characters library (the Characters folder in the data folder), Recently Deleted, the Exports folder and the added fonts. None of these tools reads another file or folder on your computer, and an import takes only a file that is already inside the library folder. A program you run in the terminal panel can still do whatever it can do on its own, as in any terminal.

### Outside agents

Open Preferences (Ctrl+,) and choose **Agents**. **Outside agents** has three choices:

| Choice | What happens |
|---|---|
| Ask | The default. Reads work. A change to the library asks you in the FormMorpheus window first. With no window open, the change is refused and the agent is told to ask you to open FormMorpheus. |
| Allowed | Changes to the library go ahead without asking. An export or an import still asks each time. |
| Blocked | Every agent is refused, reads included, and so are the agents in the terminal panel. A question that was waiting is answered Deny. |

An agent you open yourself in the terminal panel is treated as yours: under Ask or Allowed it makes library changes without asking, and an export or an import still asks. An outside agent is always named as one in the question, whatever name it gives itself. FormMorpheus seals the choice with a key kept in the system keychain. If the setting is changed from outside the app to allow agents, FormMorpheus ignores that change, asks again, and says so in Preferences. On a computer with no system keyring at all, such as some Linux setups without a secret service, Allowed cannot be sealed, so it is not offered and outside agents ask each time.

A tool call with an argument the tool does not take, or of the wrong type, is refused with a message that lists what the tool takes. So is a `run_command` parameter the command does not take.

`import_file` takes a path exactly as written: an absolute path, with no spaces around it, no `~`, no `..` part and no `name:` prefix. The file must be a regular file inside the library folder, not a link to somewhere else and not a hard link, and the window reads that same file only. An export never replaces a file: when the name is taken, by a file or a link, it gets a number.

### Connect a client

1. Start FormMorpheus: the app, or `./formmorpheus` from source. An export or an import needs the window to be open.
2. Open Preferences and choose **Agents**. **Connect a Client** shows two ways in.
3. A client that connects by address takes the **MCP address**, `http://127.0.0.1:<port>/mcp`. The engine listens on this computer only. The desktop app shows its own port there (it tries 9496 first). From source the engine's port is 9494, so the address is `http://127.0.0.1:9494/mcp`.
4. A client that starts its own server takes **Standard input and output**: the command `./formmorpheus run mcp` (`formmorpheus.bat run mcp` on Windows), run in the FormMorpheus folder. It passes each message on to the running engine, which it finds at `FORMMORPHEUS_MCP_URL` or `FORMMORPHEUS_PORT` when you set one, and otherwise on port 9494 or 9496. When no engine answers, it starts the engine of that FormMorpheus folder once; `FORMMORPHEUS_MCP_AUTOSTART=0` turns that off. With the installed app the command is the engine program inside it with `mcp` after it (`formmorpheus-engine mcp`); when the app is not open, it opens it and waits for its engine.

`./formmorpheus agents` sets up clients for you:

- `./formmorpheus agents install` writes FormMorpheus's entry for Claude Code and Grok Build (`.mcp.json`), Codex (`.codex/config.toml`) and Cursor (`.cursor/mcp.json`) in the FormMorpheus folder, and in the folder you ran it from when that is another one. It adds OpenCode's entry under `mcp` in `~/.config/opencode/opencode.json`. It adds Antigravity's entry in `~/.gemini/config/mcp_config.json` and copies the `formmorpheus` skill into the skills folders these programs read. Entries for other servers are kept, and a file it changes is first copied beside itself with `.bak` and the date added to its name. `--dry-run` lists what it would do and writes nothing.
- `./formmorpheus agents sync` is for people who change FormMorpheus itself: it mirrors the skill pack to `.agents/skills` and writes `agents/manifest.json` from the server's code. `--check` changes nothing and exits with 1 when something is out of date.

After `install`, open the client in your folder, approve the `formmorpheus` server when it asks, and try "List my movies and export the newest as MP4". The export asks you in the window.

### The question in the window

When an agent needs your yes, a box opens in the middle of the FormMorpheus window. It names the agent (or says an outside agent), says what it asked to do, such as "rename the movie Intro to Opening", and reminds you that you can turn this off in Preferences, Agents. When several questions wait, it shows them one at a time.

The box shows every value the agent sent with the request, in full. Characters that do not print, or that change the direction of text, are shown as codes such as `\u{202e}`, and the value of a field whose name looks like a password, token or key is replaced by a short fingerprint. A request too long to show is refused without asking. At most four questions wait at a time.

- **Deny**: nothing is done. For the next 2 minutes that same kind of change is refused without asking again. Escape also denies.
- **Allow once**: this one request goes ahead.
- **Always allow this change, for any outside agent, until FormMorpheus restarts**: this kind of change (one tool, or one action of `manage_movie`) goes ahead without asking until the engine stops. It does not change the Outside agents setting. It is not offered for an export, an import or another request that always asks, for `run_command` or `comfy_generate`, or for a request that carries a password, token or key.

An answer clicked within a second of a new question appearing is ignored and the question is shown again, so a question cannot slip in under a click. If nobody answers within 90 seconds, the question closes and nothing is done.

### Keys

Three keys keep other programs on this computer away from the engine:

- **The window key** is for the FormMorpheus window only. The desktop app hands it to its own window. From source, `./formmorpheus` prints an address with a one-time code (`formmorpheus window: open http://localhost:5194/#claim=...`); open that address, and the page uses the code once to take the key. Another tab, or a page opened without the code, cannot take it. The code is printed only on a terminal and never put on a command line.
- **The agent key** is for `/mcp` only. The engine writes it to `mcp-agent.key` in the data folder, readable by you only, and makes a new one at each start. `./formmorpheus mcp` sends it for you, and the Claude Code entry that `./formmorpheus agents install` writes reads it each time it connects; no entry ever contains the key. A client that takes the MCP address by itself sends it as `Authorization: Bearer <key>`.
- **An agent tab** in the terminal panel has a token of its own, also for `/mcp` only.

A request with no key, or the wrong one, is refused.

### The terminal panel

The terminal panel runs a shell and the agent programs beside the Stage and the Timeline.

- **Open it** from Window · Terminal, or press Ctrl+`. Press Ctrl+` again, or the close button, to hide it; the programs in it keep running. Window also has the Assistant, New Terminal and Claude Code (Shift+Ctrl+`).
- **Tabs**: the plus button opens a shell in your home folder, and the Claude Code button opens Claude Code. Codex, OpenCode, Grok Build, Cursor, Antigravity and Ollama each get a button in the panel's head when they are on this computer, and a row in the More agents menu. OpenCode's tab is connected to the open movie over MCP like the others; Ollama runs the model chosen for it in Preferences, Providers, or the first one it has. Every program has its own tab. **Restart this tab** runs a program again, and **Close this tab** ends it. A tab whose program has ended is struck through.
- **Ask Claude Code**: type a request in the line at the bottom of the panel and press Enter. Claude Code opens in a tab with your words, the open movie's name, the frame and the ids of the selected content.
- **Move and resize**: the side button moves the panel to the right of the window, and back to the bottom. The right side needs a window at least 900 pixels wide. Drag the panel's edge to make it larger or smaller. FormMorpheus keeps its side, its size and whether it was open.
- **Installing**: when Claude Code, Codex, OpenCode, Grok Build, Cursor, Antigravity or Ollama is missing, the panel says so, shows the maker's install line, and offers an Install button (in the More agents menu, and in the note about Claude Code). One click runs that line in a new tab, where you see it run: PowerShell on Windows, your own shell elsewhere. When it is done, FormMorpheus looks for the program again and opens it. Window · Install Agent Program has the same seven commands. Each program asks you to sign in the first time; for Claude Code, type /login. Grok Build needs a SuperGrok or X Premium+ plan to sign in.
- **Where they work**: Claude Code, Codex and Cursor work in the `Agent` folder inside your settings folder (Preferences · General shows where it is); `FORMMORPHEUS_AGENT_DIR` picks another. Antigravity, Grok Build and OpenCode each work in a folder of their own there. When a program is installed but not found, set its path in `FORMMORPHEUS_CLAUDE_BIN`, `FORMMORPHEUS_CODEX_BIN`, `FORMMORPHEUS_OPENCODE_BIN`, `FORMMORPHEUS_GROK_BIN`, `FORMMORPHEUS_CURSOR_BIN`, `FORMMORPHEUS_ANTIGRAVITY_BIN` or `FORMMORPHEUS_OLLAMA_BIN`.

Closing FormMorpheus ends every tab.

### Providers and the Assistant

Preferences · Providers chooses the language model the Assistant talks to: OpenCode, OpenCode Go, Anthropic, OpenAI, xAI, Google, OpenRouter, Ollama, LM Studio, or a provider of your own (Add Your Own Provider: a name, the address of a server that speaks the OpenAI chat completions protocol, a key and a model). List Models asks the provider for its models. Keys are kept in your computer's keychain, or where it has none in an encrypted file only you can read, and go only to their own provider's address.

The Assistant is off until you tick Turn on the Assistant. Then Window · Assistant opens its tab in the terminal panel: say in words what you want done, and it runs FormMorpheus's own menu commands, one at a time, in the open window, where you see each change and can undo it. It names every command it ran. Commands that cannot be undone are not offered to it.

### FormMorpheus on Android

FormMorpheus for Android (Android 14 and newer) is the same window and engine. On a wide window with a mouse it looks as it does on a computer; on tablets and phones its buttons and menus are touch-sized. Open a movie (`.fmo`) or bring in a picture, video or sound from another app with Open with or Share. File, Open Movie File and the import commands open Android's file picker, where `.fmo`, `.psd`, `.abr`, `.brush` and font files can be chosen too. Exports go out through Android's save sheet (see Where your files are on Android and the iPad). Preferences, the theme and the language are kept when the app closes.

- **Drawing and editing with a finger.** A finger takes the nearest key, handle or edge within reach, so you need not hit it exactly: on the Stage, the Timeline, the frame grid, the Graph and in Draw and Paint. A mouse and a pen are as exact as before.
- **The keyboard.** The field you type in scrolls into view above the on-screen keyboard. In a short window the panel you type in takes the Timeline's room until you are done.
- **On a phone** the Vector Studio's panels start as icons beside the canvas; tap one to open it. The Timeline's bar scrolls sideways, with an arrow at the end where more follows.

The terminal panel on Android has three tabs: the Assistant; Termux agents, which starts Claude Code, Codex, OpenCode or Grok Build installed in Termux once you allow FormMorpheus to run commands there (Android settings, Apps, FormMorpheus, Permissions) and add `allow-external-apps=true` to `~/.termux/termux.properties`; and Ollama, which reaches an Ollama server by its address and makes the model you pick the Assistant's. What needs a computer is not offered on Android: terminals inside the app, FFmpeg exports, video proxies, the built-in voice and subtitles made from a sound. A video that the device cannot play or make says what to do instead.

## New in 0.39.0

**Generate with Comfy.** Create · Generate with Comfy... sends the selected blocks to a Comfy server and brings the result back on new tracks, in one undo step. It makes a fluid shot from the keyframes of a Flipbook, animates a drawing, erases, adds or relights something in a video from a drawing painted over its first frame, makes a matte, or upscales a video. It needs Comfy-FormBridge-Suite on the server. Preferences · Comfy holds the server's address, Test and the sign-in key. Desktop only. See Generate with Comfy.

**Agents and Comfy.** `comfy_status`, `comfy_workflows` and `comfy_job` read, and `comfy_generate` asks first. See Agents.

## New in 0.38.0

**On iPad, AI Voice.** The Online tab works with your own key, kept in the iPad's Keychain. The built-in voice needs a computer; use Voice app with the address of a speech server on a computer on the same network, by number or by a `.local` name. Only an address on your own network is accepted, and the iPad asks once for local network access. See AI Voice.

**On iPad, listening for subtitles.** Subtitles from this sound uses the iPad's own speech recognition, on the iPad only, with no model to download. The iPad asks for permission the first time. See Subtitles.

**On iPad, My scenes.** Save as Scene, rename and delete work, scenes are kept in the Scenes folder of the FormMorpheus folder in Files, and a deleted scene waits in Recently Deleted. See My scenes.

**On iPad, Walk To Here.** Touch and hold the spot on the Stage with a character selected. See Walk.

**On iPad, easier to touch.** The Build panel, the scene strip, the AI Voice and Subtitles cards and Save as Scene have larger touch targets. Held upright, the Timeline's top row no longer overlaps, the AI Voice card scrolls and stands above the on-screen keyboard, and the Character Builder's view switch is larger.

**Not on iPad.** The built-in voice, Save to a chosen folder in Export, outside agents and the terminal panel, and Pen Link.

**In the Camera tab,** a track with no name shows the name of its first content in the Depth list.

## New in 0.37.0

**The Build panel has seven tabs.** Characters, Actions, Scenes, Props, Effects, Create and Camera, in two rows. See The Build panel.

**Character views.** A character made in the Character Builder can face the front, three-quarters, the side or the back, and be flipped, from a View row in the builder, from Content · Character View, from the content's right-click menu or from the Characters tab. Keyframes, actions and lip-sync stay. The side view is a near profile, and the starter actions are drawn for the front view. See Character views.

**Props.** A Props tab with 49 objects in three styles and eight categories, with a search box. A click adds one at the Playhead on a new track, standing on the floor guide when there is one. See Props.

**Five more starter scenes.** Office, Castle Hall, Space Station, Beach and Living Room make ten. A starter character added to a movie of another size than 1920 by 1080 now stands at the scene's size. See Starter scenes.

**My scenes.** Save as Scene... keeps the tracks you tick as a scene of your own in the Scenes folder of the data folder, and a click on it in the Scenes tab lays it behind any movie. Rename and delete are on the tile; a deleted scene waits in Recently Deleted. See My scenes.

**Scene effects.** Rain, Snow, Fog, Blowing Leaves, Dust, Confetti, Fireflies, Bubbles, Sun Rays, Sunset Glow, Night, Spotlight and Lightning, laid over the whole movie from the Effects tab, each with a strength and a start and end. They stay visible while you drag content on the Stage. See Scene effects.

**Camera moves and transitions.** The Camera tab has Push In, Pull Out, Pan Left, Pan Right, Tilt Up, Tilt Down, Push In on Selection, Whip Pan, Slow Drift, Shake and Reset Camera Here, with a length of 0.5, 1, 2 or 4 seconds. A click writes camera keys from the Playhead and plays once. The transitions are tiles with moving diagrams. See Camera.

**Scenes on the Timeline.** A strip above the Timeline cuts the movie into named scenes: go to one, rename, focus and loop in it, duplicate, move earlier or later, add an empty scene, or delete a cut or a scene with its content. A scene has no tracks of its own and cannot be dragged to reorder. See Scenes on the Timeline.

**Depth made easy.** A Depth step for each track (Far background to Close foreground) in the track's menu, and Spread Tracks by Depth and Flatten Depth in the Camera tab and the Movie menu. The camera moves far things less. See Depth.

**Walk.** Walk in place is a walk with planted feet. With one character selected, right-click the Stage and choose Walk To Here, or use Content · Walk for Walk In from Left, Walk In from Right, Walk Off Left and Walk Off Right. See Walk.

**In the Characters panel,** a character you made in the builder and saved has Edit in Character Builder.

**Fixed.** A double-click picks a character's part where it is drawn, and now finds thin parts such as lower legs, forearms and brows. Update from Source brings in a part hidden in the vector app as hidden, and shows it again when the file shows it; a part you hid in FormMorpheus stays as you set it unless the file changed. Scene effects and subtitles stay visible while content is dragged on the Stage.

## New in 0.36.0

**The Build panel.** View · Build Panel opens a panel beside the Stage with Characters, Actions, Scenes, Create and Camera. A click on a character adds it at the Playhead, a click on an action applies it to the selected character, and a click on a scene adds it behind everything in the movie. See The Build panel.

**The modes and Preview.** Compose, Perform and Keyframe are a compact switch in the Timeline's top row, after the Theater and Camera mode buttons, and on a narrow window only the icons show. A Preview button plays the movie from the first frame, full screen. See Modes.

**Where exports go.** A Save to row in the Export card sends exports to this browser's download folder, to a folder you choose, or asks each time. It replaces the Advanced checkbox "Choose a folder to save to". See Where exports go.

## New in 0.35.0

**27 languages.** AI Voice, Subtitles and the menus and notices added since 0.31.0 are now in all 27 languages the app has.

**Explained.** The manual says where the data folder is on Windows, macOS and Linux, has a walkthrough, Make a character talk, and explains Frame A and Frame B in the Character Builder, starting a new character from an existing one through an SVG, what Theater is, and how track order decides what is in front.

## New in 0.34.0

**The selection box.** On the Stage the box hugs what is drawn: a character's box is the character, and a drawing's box is its ink. A click picks what is under the pointer, and a drag that starts on the selected content moves it without selecting something else. Side nodes on a character or group scale it whole and keep its proportions. See Compose.

**Right-click on content.** The Stage opens that content's menu, with Apply Action... for a character and an Arrange group (Bring to Front, Bring Forward, Send Backward, Send to Back).

**Actions.** An applied or swapped action plays once from its start and the Playhead goes back, with a notice "{action} applied to {character}". Drag either edge of an action's strip on a selected character block to make it longer or shorter. See Actions.

**The Character Builder.** Mine lists the characters you saved, a saved one shows there at once, and Add to Movie closes the builder.

**Starter scenes.** Content · Add · Add Starter Scene to This Movie... adds a scene's backdrop and props behind everything in the open movie. In the chooser a click picks a card and the button takes it; a double click takes it at once. See Starter scenes.

**Character as SVG for Vector App.** The file lists the parts back to front as the Stage draws them, hidden parts are written hidden, and importing keeps that order and keeps parts and shapes hidden in the vector app hidden. See Working with a vector app.

**Looks.** Block names on the Timeline are readable in the light themes, the Theater button says where it goes, Movie settings is not cut off, and menus never run taller than the window.

## New in 0.33.0

**Subtitles.** Content · Add · Subtitles..., or More in the Create card, opens a card. Tick Show subtitles in the video and the lines are drawn on the Stage and in every export. One look serves all the lines: font, size, position (top, middle or bottom), text color and a dark band behind the words. See Subtitles.

**From AI voices.** AI voices add their subtitles by themselves when they speak, and From AI voices makes them again for sounds spoken earlier.

**From a recording or a sound file.** Select its block on the Timeline and press Subtitles from this sound. Listening runs on this computer in the built-in voice's runtime with a model of its own, a one-time download from the card, and nothing is sent anywhere.

**Editing and files.** Lines can be edited in the card (text, start, end), added at the Playhead and deleted, each one an undo step. Import a .srt or .vtt file, and export the lines as either.

**Agents.** `list_subtitles` reads a movie's subtitles, and `set_subtitles` changes them after you say yes in the window.

**Not yet.** The card's labels in languages other than English.

## New in 0.32.0

**AI Voice.** Content · Add · AI Voice..., or More in the Create card, opens a card where you type what to say, choose a voice and press Speak. The spoken sound lands on the Timeline at the Playhead on a sound track, so fades, pan, Lip-sync onto a character's mouth and export work on it. See AI Voice.

**Three voices.** The Offline tab's **Built-in voice** is Kokoro, which runs on this computer with no account and no internet after a one-time setup (Python 3.10 to 3.13 and a model of about 340 MB), with 54 voices and a speed from 0.5 to 2. **Voice app on this computer** speaks through a voice app that answers the common speech API on this computer, which is how a cloned voice is used. The Online tab speaks with your own key, kept in the system keychain, and sends your text only when you press Speak.

**Words kept with the sound.** Each spoken sound remembers its words and the timing of each sentence inside the movie file, for the subtitles coming in the next version.

**Agents.** `list_voices` reads which voices are ready, and `add_voice` speaks a line onto a movie's Timeline after you say yes in the window.

**Not yet.** Subtitles in the video, and the card's labels in languages other than English.

## New in 0.31.0

**The Character Builder.** Make a character by choosing instead of drawing: Build a character in the Characters panel, or Content · Character Builder.... Start from a preset, then shape it on a live preview: seven kinds (Human, Robot, Alien, Monster, Fox, Dino and Sprout), skin, height, build, shoulders, head size and frame, the face, 16 hair styles and 16 outfits with a color for each piece. Randomize makes a new look and Reset goes back. Add to Movie puts it in the movie in one undo step, and Save to Characters keeps it with its recipe. See The Character Builder under Characters.

**Built characters.** A built character is a real character with a part for every piece: hip, body, neck, head, eyes, brows, mouth, upper arm, forearm and hand, thigh, shin and foot on each side, the hair in three parts and the outfit's own pieces, each following the part it hangs from with a pivot at its joint. A fox and a dino have a tail of their own on the hip. Its mouth is a mouth chart of the eight shapes drawn for its face, so Lip-sync from Sound works on it at once. Edit in Character Builder... on its menu opens it again, and Apply changes it in one undo step, keeping its keys, actions and lip-sync; a piece the new look no longer draws is hidden with its keys and comes back when it returns.

**26 starter characters.** The Characters panel's Starter list holds the five drawn ones and 21 built ones: Maya, Ingrid, Zuri, Mei, Rosa, Amara, Jade, Leo, Karl, Arjun, Finn, Otto, Dev, Walt, Sami, Bolt, Zib, Moss, Pip, Rex and Sprig, each row with its figure and what it is. Open in Character Builder starts the builder from a built one. They stand on a starter scene's floor like the drawn ones.

**Starter actions.** Twelve now: Run, Dance, Talk and Cheer join the first eight. On a built character the starters use its forearms, shins, feet, eyes, brows, hair, shadow and tail: Idle breathes and blinks, Walk in place lifts each leg, Wave Hello waves from the elbow and wrist, Jump crouches and reaches, Sit keeps the feet on the floor. Talk steps the mouth through its shapes, Run, Dance, Cheer, Wave Hello and Jump open it, and the looping ones ease in and out at the ends of their span. On the drawn starters and your own SVG characters the actions are as before.

**Placement.** Characters added to a movie without a floor take spots spaced for their full size, so they stand side by side instead of overlapping.

**In your language.** The Character Builder, the starter characters, their tags and the new actions are in all 30 languages, with Mexican Spanish and Canadian French words for the clothes, and the builder lays out right to left in Arabic.

## New in 0.25.0

**Characters.** An SVG with one group per body part opens as a character, with parts, pivots and parenting. Make Character does the same for a Group you built. View · Characters lists five starter characters and the ones you save with Save to Characters; Add to Movie puts an independent copy in any movie, each character at its own spot across the frame. Lip-sync from Sound... can fill a character's mouth, and Use as Mouth Chart... gives any character a mouth from an SVG of the eight shapes. Double-click a character to pick one part and move, turn or key it alone. Recently Deleted keeps deleted characters, and outside agents have `list_characters` and `add_character`. An SVG with no groups opens as one part for each run of loose shapes, a group hidden in the file (hidden or not displayed) arrives hidden with its art, and `preserveAspectRatio` is honoured.

**Actions.** Apply, swap, clear and save named motions on a character, shown as strips on its block. Eight starter actions ship (Idle, Nod, Shake head, Wave Hello, Point, Walk in place, Jump and Sit), they fit each character's size and facing, and an action travels as a `.fmact` file.

**Starter scenes.** File · New from Starter Scene... opens one of five original scenes (Corner Street, Park, Kitchen, Classroom and Stage) as a new movie, with a floor guide. The props are drawn to the starter characters' scale, and each starter character you add stands at its own spot on the floor.

**Vector app.** File · Round Trips · Character as SVG for Vector App... sends a character out and links it. When the file is saved in the vector app, the character updates by part name and keeps its animation, in the desktop app and for a link this computer made; a link that came in a movie from elsewhere waits for Relink Source... once. Update from Source..., Unlink Source and Relink Source... are on the character's menu.

**On iPad.** The iPad keeps a Characters library in the Files app, and SVG and `.fmact` files open from Files. You build the iPad app yourself; it was built and run on an iPad Pro 13-inch (M5) with Apple Pencil Pro on iPadOS 26.3.

**The manual.** Transitions has its own section under Compose, and Coming from another animation app covers scene-based apps.

## New in 0.18.0

**A new icon.** FormMorpheus has a new app icon on the desktop, in the browser tab and in About.

**On iPad.** You build the iPad app yourself on a Mac with Xcode and an Apple developer account (a free one works, but then it needs the iCloud step in the build guide, and the library stays on the iPad instead of iCloud Drive); the steps are in [Build FormMorpheus for iPad](https://github.com/nodemode-dev/formmorpheus/blob/main/docs/ios/BUILD.md). On iPad, movies live in the FormMorpheus folder of the Files app, and movies, pictures, video and sound open from Files (a movie from elsewhere is copied into your Library, so the original is never changed). The menu bar and keyboard shortcuts work with a hardware keyboard. Apple Pencil Pro squeeze and double tap can switch to the eraser, show the color picker, undo, or follow the choice made in the iPad Settings app, and barrel roll turns brushes that follow the Pencil's angle. Draw with Pencil only keeps fingers for panning, zooming and gestures. Export uses the iPad's own video encoders, including HEVC with transparency where the iPad supports it. If iPadOS closes the app's drawing area to free memory, your latest snapshot opens again. Help > About FormMorpheus > Diagnostics checks the iPad and saves a report to send with any problem.

**On iPad, from 0.23.0.** The iPad app runs on iPadOS 16.4 or later; squeeze, barrel roll and the Pencil haptics need iPadOS 17.5. A ProRes video (422 or 4444) now imports: the iPad converts it with its own encoders, ProRes 4444 with transparency to HEVC with transparency and everything else to H.264, which takes a moment for a long clip. HEVC with transparency imports as it is. Whether the transparency shows depends on the iPad's video decoder: if the first frame comes out with none, a notice says so. A video the iPad cannot read at all, a video over 2 GB, and sounds or pictures the iPad cannot decode are still refused with the reason. On Home, the second place under Library is iCloud Drive: tap it to keep the library in iCloud Drive > FormMorpheus (On This iPad takes it back). Nothing is copied when you switch, so use Copy to iCloud Drive in the Theater to bring movies across. Movies saved there appear on your other iPads signed in to the same Apple Account; one that has not arrived yet downloads when you open it, or shows once iCloud has brought it over. When iCloud Drive is off or no one is signed in, Home says so.

## New in 0.17.2

**Brushes.** Bristle, oil and knife brushes keep their streaks along the stroke in every direction and around curves, with highlights that follow them. Paints no longer show a repeating pattern in their body, and Round paint and Gouache break up at a dry edge.

**Bringing work in.** Choose several numbered pictures, or drop a folder of them, and import them as one Flipbook at the frame rate you type. A project file from another animation app is explained: its timeline cannot be read, but any pictures and sounds found inside go to the media bin, and the message says how to export your work from that app.

**Pens and tablets.** A stroke is kept when the system interrupts the pen, a pen resting still never opens the color picker mid-stroke, and a palm on the screen gives way to the pen. A tablet that reports pressure as a mouse can turn on Use pressure from the mouse in Pen and Tablet. Pen Link lifts cleanly when the tablet's page is hidden or the connection drops.

**Systems.** On a system that cannot encode a video or sound format itself, export hands it to the engine. Text spacing, animated pictures and previews have fallbacks on older systems, and the graphics card path falls back to drawing without it when a movie is too large for it or the card resets. If the system is too old to run FormMorpheus at all, one message says what it needs.

## New in 0.17.1

**Brushes.** Chrome reads as polished metal, Rough hatch lays real diagonal hatching that keeps its angle on any stroke, and Sumi ends cleanly. Charcoal, chalk and pastel sticks shade wide whichever way the pen leans, and Grain airbrush starts as a soft cloud. Bristle brushes fray at the end of a tilted stroke, knives end in a rounded point, and the opaque paints widen with pressure and break up at a dry edge. Watercolor leaves no tint on bare paper and beads only where the pen really stops.

**Editing.** Copy blocks from one movie and paste them into another, with their pictures and sounds. Trimming several selected blocks trims them all at once. Ungroup waits until one group is selected.

**Help and export.** The manual in Help can show what each version added, and its search highlights matches and steps through them with Enter. The Export window names any font that is missing and offers to fix it.

## New in 0.17.0

**Groups.** Expand a Group on the Timeline to see its own tracks. Drag blocks into and out of it, and Create adds content inside the open Group.

**Timeline and Stage.** Hold the toolbar between the Stage and the Timeline, or the strip just above the ruler, and drag to resize them. H hides the selected content. Hold a blank part of a lane and drag to move the track. A one-finger drag on an empty lane pans. The track menu has Cut, Copy, Duplicate and Paste tiles. Blocks carry their mask kind as a label, video blocks show film edges, and Text blocks show their text. The Stage timecode reads hours, minutes, seconds and frames, and Enter duration takes hours, minutes and seconds. Changing the frame rate keeps every frame on its frame by default (the movie plays faster or slower); Keep timing moves blocks and keys so each keeps its length in seconds.

**Keyframes.** Ease in now starts slowly and Ease out ends slowly, as their names say (movies made earlier play exactly as before; only the labels moved). Reverse keyframes mirrors around the content or the selection, so lanes stay in step. Edit anchor never moves the picture. Warp meshes gain Add row and Add column. Swipe a red row left in the Action card to clear it.

**Draw and Paint.** Create · Drawing and Create · Flipbook open Draw and Paint (Preferences can keep you on the Timeline). Size and opacity markers start empty, Color history keeps ten colors and shows at the top of Palettes, and the brush panel has a search button. ColorDrop fills under soft stroke edges. Hold a second finger to make a square or circle selection. Crop and Resample show their progress.

**Brushes.** Oil and bristle brushes no longer show blocks or seams at light pressure, knives smear the paint below, glaze builds a film, watercolor bleeds into a wet wash and settles unevenly, inks pool and taper, gouache and acrylic show grain and a dry edge, texture brushes are continuous, spray is a mist, color pencil reaches full color, charcoal and pencil shade wide when tilted, and Charcoal roll, Marker roll and Calligraphy roll turn with the pen. Hold a brush to open its menu.

**Import, fonts and sharing.** Open `.procreate` artwork as a layered Drawing. An import goes onto the highlighted track when it fits. Fonts installed once are in every movie (Fonts library); a movie whose font is missing asks to replace or keep it; `.ttc` collections bring every face. Share in the Theater offers the movie file, a video or frames, and frames can be saved into a folder.

**Help.** Help links to the handbook, community and video tutorials on the web, and recovery points can be shared.

## New in 0.16.0

**Theater.** Choose Gallery or Library layout in Preferences. Right-click a movie for Info... (size, length, frame rate, tracks, file size, dates) and Tags...; filter the Theater by tag. A cloud folder you keep in sync can receive copies (Copy to Cloud). A movie reopens at the frame where you left it, and its poster is that frame. View can hide the menu bar and the status bar.

**Timeline.** Alt-click a block's checkbox to hide just that block. Right-click a track's header or empty lane for the track menu. J, K and L shuttle back, stop and forward. Hold Space and drag to pan. The ruler shows bold seconds and frame numbers together, and dragging it scrubs (hold Alt to scale time). Flipbook blocks show their drawings on paper cells with a color chip. Movie settings · Timeline has an Editing group for snapping and sound previews.

**Keyframes, Stage and camera.** Click a key in an expanded lane to type its value; drag several keys together; K adds a key, Shift+K and Alt+K step between keys, 1 to 4 set the easing. Pictures read 100 percent at their fit. Several selected blocks share one box in Compose. Moving the anchor keeps the picture still. The camera has shake, follow and a parallax depth per track, and Perform shows a count-in before a take.

**Effects and titles.** New effects: Ripple, Halftone, Outline, Gradient Map, Glitch, Kaleidoscope, Hue Range Shift, Sharpen Radius and Gaussian Blur X Y; each effect in a stack has its own on and off switch, and Color Correction's curve points can be keyed. Adjustment blocks work inside groups. Titles have presets, a gradient fill, glow, text on an arc, wave or circle, and animators that act on a range of letters, words or lines. Motion blur covers opacity, time remap and text.

**Drawing.** Watercolor pools where the pen rests, darkens at its rim and bleeds into a wet neighbour; oil frays at stroke ends and widens with tilt; chalk is grainier. Brush Studio has pressure and tilt popovers per setting, Position scatter beside rotation Scatter, a reset point and a Pressure and Smoothing card (double-click a brush). The canvas shows the brush outline as you hover. The Layers panel has swipe, two-finger and pinch gestures, the color disc cycles white, black and grey on a double-click, the Flipbook strip tears off into a Mini Flipbook, and a Libraries screen shows every brush library. Long painting sessions stall less.

**Export and sound.** Every export shows frames done, time elapsed and time left, with Cancel, and a chip keeps showing it when the dialog is closed. New: MP3 through your ffmpeg, size targets for HEVC and ProRes, chapters from markers, a sprite sheet, copy the current frame, and 480p. Safe areas are clearly drawn, with 1:1 and 4:5 frames. Meters read loudness and true peak, a ducked track shows its gain reduction, and View · Add Markers on Beats marks a sound's beats. The media bin can make proxies of large videos for smooth editing; exports always use the originals.

**Pens and Pen Link.** Pen Link shows a QR code of its address, limits pairing tries per device, and tells the tablet to open Draw and Paint when it is closed; its page follows the tablet's language. Brush files can keep their own pixel sizes, and a dual tip, zip-compressed patterns and 32-bit tips are read.

## New in 0.15.0

**Your movies save themselves.** A new movie is in the Theater the moment you make it, and every change is saved as you work. Leaving a movie never asks; its poster is the frame under the Playhead. Ctrl+S saves at once, and Duplicate as... makes a copy.

**Pens and tablets.** Pressure, tilt, eraser end and barrel buttons from drawing tablets, a Pen and Tablet page with a test pad and a pressure curve, palm rejection, and Pen Link to draw from a tablet's browser. See the sections above.

**Brushes.** Oil brushes paint with separate hairs that streak and pick up the paint below; watercolor pools and darkens at its edges, bleeds into a wash that is still wet, and no longer runs dry on a long stroke; pencils darken with pressure and shade wide when tilted. Brush files bring their presets (see Brush files).

**Draw and Paint.** Hold at the end of a stroke to snap it to a line, arc, ellipse, rectangle or polygon (QuickShape), Shift+click for a straight line, hold the pen or mouse still to pick a color, the size bubble previews the stroke, a grouped blend list previews as you go, ColorDrop can keep filling, Select starts on Automatic, and the Flipbook strip is simpler, with the rest under More.

**Timeline.** Track headers with names, hide, lock, mute and solo (View · Track Headers); dragging a block shows where it will land and makes a new track between lanes; the block menu is grouped; the ruler counts seconds when zoomed out; double-click steps the zoom; Z zooms to the selection and Shift+Z to the loop range.

**Keyframes and Perform.** Compose edits the base transform only, scale can flip past zero, the Action card has Move and Filter, the parameter card stays open while you drag, snapping waits for Shift, a readout shows position, scale and angle while dragging, and Perform has Retake (Shift+R), a pre-roll and a punch range, and keys to rotate (R) and scale (S) with a mouse.

**Look.** Popovers and dialogs grow from their button, menus are glass, the Create menu is a card of tiles, the Theater is a poster wall, and Movie settings keeps its tabs at the bottom.

## New in 0.14.0

**Effects.** The Action menu's Live Filters now include Drop Shadow, Glow, Color Correction (levels, curves, color balance, exposure, temperature and tint, vibrance), Vignette, Pixelate, Directional Blur, Radial Blur (drag its center on the Stage), Motion Blur, Chroma Key (pick the key color on the Stage, view the matte) and Luma Key. Every setting can be keyed. Movie settings · Timeline turns on motion blur for the whole movie.

**Titles, shapes and solids.** Select words in a text and use Edit Style to give them their own font, size, color and outline; the Effects tab adds a shadow and a background box, and the Animate tab builds text on and off by letter, word or line (fade, slide, scale, rotate, blur, typewriter). Create · Shape draws rectangles, ellipses, polygons, stars, lines and pen paths with gradient fills, dashed strokes and an animated trim; Create · Solid fills the movie with a color; an Adjustment block applies its filters to everything below it.

**Sound.** The Sound effects card adds EQ, compressor, reverb, noise gate and de-esser to a block or a track, a track can duck under another, the Timeline shows level meters, and Export · Sound only writes WAV, M4A or Opus, or one file per track.

**Export and media.** Presets for common shapes and limits (and your own), a target bitrate or file size with a size estimate, a frame rate and scale for the export, fit or fill into another shape, animated WebP and APNG, a layered PSD of the current frame and frame zips named by timecode. Every export, including movies with video, now renders in the background. View · Media Bin lists the movie's pictures, video, sound and fonts, where each is used, and replaces or relinks them.

**Drawing.** Painting now runs off the main thread. Wet brushes drag paint along the stroke, pencils and charcoal respond to light pressure, Materials can add shine (gloss, metal, light angle), and palettes import and export (including from a picture). In a Flipbook, Timing sets shooting on ones to fours, Exposure Sheet shows frames, holds, sound and notes in a grid, and Underlay puts a picture or video under the drawing as a reference.

**Keyboard.** A skip link is the first Tab stop on Home, in the editor and in Draw and Paint.

## New in 0.13.0

**Brush Studio.** Right-click a brush and choose Edit Brush, or New brush in the brush panel's menu. A live drawing pad sits beside the brush's sections: Stroke path, Taper, Shape, Grain, Rendering, Wet mix, Color dynamics, Dynamics, Pencil, Pressure curves, Properties, Materials and About this brush. Every slider has a number, double-click a label to reset it, Undo last change and Reset brush step back, and a built-in brush is saved as a copy. Shape and Grain have libraries of tips and paper grains to pick from, and brush size can follow the canvas size.

**Paint.** Wet brushes now carry paint: they pick up and mix the colors already on the canvas (blue over yellow makes green), drag them along and leave wet edges; the rendering modes really differ (glaze builds up thin films, blending mixes). Pencils, charcoal, chalk, bristles, sponges and airbrushes each have their own tip and grain. Big Drawings with many layers use less memory, and long strokes keep the screen moving.

**Sound.** Create · Record sound... records a voice-over onto the Timeline: pick the input, watch the level, count in, and the movie plays while you record. Each take gets its own track; Use or Delete picks between them, and a punch-in can replace part of a selected sound. Content · Sound... sets level, pan, fade in and out, normalize, mute and solo; fades also have handles on the block.

**Editing.** Blocks snap to other blocks, the Playhead, markers and keys (View · Snap, hold Ctrl or Cmd to move freely). M adds a marker at the Playhead; Alt with the period or comma jumps between them. Content · Speed changes speed (25% to 400%), reverses or freezes a block. Two blocks side by side on a track can have a crossfade, a dip to color, a wipe or a push between them, with a handle for its length. Pictures and video can Fit, Fill or keep their size. Keys can bounce, be elastic or overshoot, loop or ping-pong after the last key, turn along their path, and be thinned.

**Help and keyboard.** Help · Help Center has guided tutorials that run inside the app on a practice movie, the manual, and Send an idea (saved as a note you can share). Every control can be reached with Tab and the arrow keys, screen readers hear names and changes, and the system's reduce motion setting turns off animations. Exports now render in the background, so the app stays responsive.

## New in 0.12.0

**Speed.** Movies with many sparse drawings play faster from the first pass, moving, scaling or turning a block on the Stage stays smooth on big movies, and a far jump into a long video reaches the exact frame sooner. Exports are drawn exactly as before.

**Brush folders.** Your brush libraries are now folders in the engine's data folder: a folder per library, a folder per set and a `.brush` file per brush you have made or changed (the built-in brushes stay built in until you edit one). Show brush folder in the brush panel's menu opens it on the desktop, or shows where it is in a browser. Files you add there yourself are left alone.

**Flipbooks and color.** Paste and Insert (in the frame menu, or Alt with Paste) puts the copied frames after the current one and pushes the later frames along; plain Paste still fills the next blank frame. The color disc's ring shows the previous color on its left half and the current color on its right.

## New in 0.11.0

**The main screen.** The movie's name sits in the middle of the title bar ("Untitled" until saved); click it to rename. A short tip appears the first time you enter Perform, Keyframe, a Flipbook or Draw and Paint (Preferences · Show tips turns them off). Holding the mouse button still on a block, a key lane or empty track area opens the same menu as a right-click. Hover the ruler to see that dragging it scales time; it numbers frames once there is room. Zooming and panning the Stage now stay smooth on big movies: the picture follows your gesture and sharpens when you stop.

**Theater.** The Library folder button at the top shows where your movies live and changes it. Copy to Folder... (a movie's menu, or the Select bar) copies movies to another folder, or downloads them in a browser.

**Drawings and Flipbooks.** A layered Drawing (from a layered file) has Convert Layers to Tracks in its menu. The Color panel has a real secondary color (click its chip to pick it, the swap button trades them), and the current color's left half is the previous color. Select several layers w/ Ctrl or Shift and Transform moves them together; Sample all layers makes a selection from the whole picture. Each filter drag continues from the current amount. Pixel perfect in the brush card draws hard one-pixel strokes. Escape no longer leaves Draw and Paint; use Finish or Enter. On touch, the strip moves with your finger and a flick carries on. Paste fills the next blank frame. A mask row's opacity scales its mask, and a mask row with nothing in it hides the row below. You can keep painting on the next frame while holding the scrub wheel with the other hand.

**Keyframes.** Click a key to open its values. Warp and Distort cards take typed positions and have a Quality choice (Smooth, Nearest, High). Double-click Stage text for Cut, Copy, Paste, Select All and Edit Style.

**Recovery.** If a window closes unexpectedly, its unsaved work is offered again within seconds in the next window.

## New in 0.10.0

**Theater.** A stack is now a real folder in the library. Drag a movie onto another to make one, onto a stack to add to it, or between cards to reorder (the order is kept). Select several movies and carry them together; hover a stack while carrying to go in, hover the back control to come out. Click a movie or stack name to rename it. On touch, hold a card to pick it up, or hold and lift for its menu.

**Crop and resize.** Settings · Canvas · Crop and resize now works on the canvas itself: drag the edge and corner handles (Shift keeps proportions), type X, Y, W and H, zoom and pan, switch to Resample to scale, hold to see the original. In a Flipbook the time bar scrubs every frame so you can check they all fit. Ctrl or Cmd+Z undoes a crop from Draw and Paint.

**Brushes and text.** Right-click a brush for Export brush, a set for Export set, or use the library's ··· menu for Export library. The Text card's Fonts list has 15 built-in families, incl. Arabic, Japanese, Chinese, Korean, Thai and Devanagari faces that load only when text needs them.

**Video and pictures.** Video w/ transparency (VP9 w/ alpha, ProRes 4444) keeps it on the Stage and in export. HEIC pictures the window cannot open go through the engine when ffmpeg 7.1 or newer is installed. Settings · Add · Insert a file adds TGA, TIFF, HEIC, BMP, GIF, WebP and AVIF pictures to a Drawing.

**Timeline.** Content · Push Content moves a block one frame earlier or later w/ what it touches; Extend and Push and Contract and Pull change a block's length and move the rest of the track. Flip Content Order reverses two or more selected blocks. Set Loop Start and Set Loop End at the Playhead make playback loop inside a range (Clear Loop Range ends it). Preferences can make the pen button play and pause, and turn rotation from a twisting pen in Perform on or off. A four-finger tap toggles full-screen preview.

**Safety.** Edit · Recover Lost Movies... offers recovery snapshots again at any time. The engine accepts requests only from this computer and from FormMorpheus's own windows, moves files safely between drives, and checks the size of what it unpacks. Movies saved by older versions open cleanly.

## New in 0.9.0

**Start.** FormMorpheus opens on the Movies grid (the Theater). The brand name at the top of Home opens About, What's New, Help and Reset Examples. Three example movies are built at first run, and Help · Take the Tour points out the Stage, Timeline, modes, Create menu and Stage Options. Hover a movie to preview it; Share offers the movie w/ its full undo history or a smaller file. Preferences · Change Library Folder... moves the library.

**Text.** Create · Text places dark text ready to type on the Stage; double-click text to edit it in place. The Text card has Fonts (built in, in this movie, on this computer, and Import font...) and Format (bold, italic, underline, strikethrough, case, size, tracking, leading, baseline, kerning, alignment incl. justify, outline, vertical text, wrap). In Compose, the side nodes of a text box set its wrap width.

**Export.** Advanced export has a preview window (Preview renders the chosen settings; it goes stale when you change them). Video can be H.264, HEVC, ProRes (Proxy, LT, 422, HQ, 4444, 4444 XQ) or VP9, in .mp4, .mov or .webm, w/ AAC or Linear PCM sound. GIF has frame duration presets, Diffuse or Stable dithering, colours and a custom palette. Frames can be PNG, JPG, TIFF, TGA, BMP or WebP.

**Import.** TGA, PSD, ORA and KRA (as a Drawing w/ its layers), AIFF, CAF and AC3 sound, and ProRes or other video the window cannot play (converted by the engine). Drop a file on the Timeline to place it at that track and time, or on the Stage to place it at the Playhead. Brush files dropped anywhere are imported.

**Drawing and Flipbooks.** Settings · Canvas · Crop and resize gives a Drawing or Flipbook its own canvas, which may reach past the movie. The strip has Previous / Next Drawing, a scrub wheel w/ Scrub Lock, labelled buttons and a hide control; Esc closes a menu first and never leaves a Flipbook. The size and opacity sliders have fine control (drag sideways or hold Alt) and a bubble w/ memory markers; hold an unselected Paint, Smudge or Erase button to carry the brush across. Smudge has a strength slider. The brush panel has libraries (Animation, Classic, Imported, your own).

**Keyframes and the Stage.** Lanes start collapsed w/ a thumbnail; the Playhead shows a line in Compose, a record disc in Perform and a clapperboard in Keyframe; when a block is animated but not keyed at the Playhead the pill turns red and a click makes the key. Right-click a key for Set easing. The box ··· menu has Edit anchor (snaps to nine sectors; Shift skips). Full-screen preview only plays and scrubs. The Timeline has on-screen time zoom and track height buttons.

**Touch and pen.** Pinch and rotate on the Stage and Timeline, two-finger tap to undo, three to redo, touch and hold for menus, a second finger as Shift while dragging, three-finger swipe down for Copy & Paste and four-finger tap for full screen in Draw and Paint. Preferences · Gestures turns them on or off.

## New in 0.8.0

**The Stage.** Ctrl or Cmd with the wheel (or a trackpad pinch) zooms toward the pointer; the wheel pans, Space-drag or the middle button pans too; Ctrl or Cmd+0 or a double-click on the empty Stage fits; Alt+Ctrl with Left or Right turns the view in 15 degree steps; Shift+Ctrl+F shows the Stage alone and plays it (Esc leaves). The zoom cluster sits at the bottom right. Stage Options (View menu, Shift+Ctrl+J, or right-click the Stage) holds the background colour, transparency, Backstage visibility, the timecode and the movie's onion skins; Movie settings · Stage shows the same.

**The Compose box.** Side nodes stretch one way (on a character or a group they scale it whole and keep its proportions, and Alt stretches one way); drag a side past the other to flip; the box's ··· menu and the content menu have Flip horizontal, Flip vertical and Reset. Alt with the arrow keys nudges 1 px (Shift 10 px). Hold Shift while moving or turning to snap to the movie's edges, centre and other contents (15 degree steps in Compose, 30 in Keyframe and Perform); Alt turns snapping off. Undo and Redo buttons sit beside the timecode; the undo depth is 250 steps.

**Keyboard Shortcuts.** Edit · Keyboard Shortcuts... (also in Preferences) lists every command: search, add or remove keys, and set them back. A key taken from another command says so.

**Flipbooks.** Creating a Flipbook opens it. In the frame strip, click, Shift-click or lasso frames; the frame menu has Split content, Fill duration and Flip frames; drag a frame's edge to change its hold; drag frames to another row. Each row has Highlight, Blend mode, Clipping mask, Cut, Copy, Paste and Duplicate. The Mini Flipbook (double-click the strip head) floats, docks to an edge, scrubs w/ its wheel and has Scrub Lock. Settings · Crop and resize scales and crops a drawing.

**Draw and Paint.** A mouse paints at full pressure. I picks a colour, G fills, right-click or Ctrl or Cmd with X, C, V opens the clipboard (Cut, Copy, Duplicate, Cut & Paste, Paste, Clear). The brush library has 19 sets; right-click a brush to rename, duplicate, delete or edit its Pressure & Smoothing; Import brushes reads .abr, .brush and .brushset files.

**Animation tools.** The Graph Editor (Alt+Ctrl+G, or Graph on an expanded lane) edits ease curves w/ handles. In Keyframe mode a Move lane shows its motion path; drag keys and handles to curve it; the crosshair is the pivot that rotation and scale turn around. Content · Parent makes one block follow another. Camera mode (the camera button in the Timeline bar) keys a pan, zoom and turn of the whole movie; a track set Fixed to screen ignores it. Bones (Action menu) rig a picture or drawing. Lip-sync from Sound... (a sound block's menu) fills a mouth Flipbook. Boil makes lines wobble; Make Boil Frames... bakes it into a Flipbook. File · Round Trips sends a drawing to formvis or the movie to formvfx and brings them back.

**Timeline and Theater.** Drag the ruler to change the time scale (drag the Playhead or hold Shift to scrub); Ctrl+Shift with the wheel sets track height; hold a trim edge until it turns red for Free Trim. Multi-select draws a lasso; hold its button to bring back the last selection. Twenty-five blend modes, and groups can pass through. On the Home Movies page, Select picks several movies; right-click for Open, Rename, Duplicate, Share and Delete; drop one movie on another to make a stack.

## Keyboard shortcuts

Ctrl is Cmd on macOS.

### Everywhere

| Action | Keys |
|---|---|
| New movie | Ctrl+N |
| Open | Ctrl+O |
| Open movie file | Shift+Ctrl+O |
| Save | Ctrl+S |
| Save As | Shift+Ctrl+S |
| Import | Ctrl+I |
| Export | Ctrl+E |
| Close movie | Ctrl+W |
| Home | Shift+Ctrl+H |
| Preferences | Ctrl+, |
| Search commands | Ctrl+K |
| Help | F1 |
| Open the menus | F10 |

### Editing

| Action | Keys |
|---|---|
| Undo | Ctrl+Z |
| Redo | Shift+Ctrl+Z or Ctrl+Y |
| Cut, Copy, Paste | Ctrl+X, Ctrl+C, Ctrl+V |
| Duplicate | Ctrl+D |
| Duplicate After | Alt+Ctrl+D |
| Split at the Playhead | Ctrl+B |
| Group | Ctrl+G |
| Ungroup | Shift+Ctrl+G |
| Add track | Shift+Ctrl+T |
| Select all | Ctrl+A |
| Deselect | Escape |
| Delete content (or the keys, panels or part you picked) | Delete or Backspace |
| Scale keeping proportions | Shift-drag a corner handle |
| Scale the whole from one side | Shift-drag a side node |
| Skew | Ctrl-drag a side node (Cmd on a Mac); with Shift, 15-degree steps |
| Multi-select | Shift+M |
| Movie settings | Ctrl+J |

### Playback and Timeline

| Action | Keys |
|---|---|
| Play or pause | Space |
| Previous frame | Left or , |
| Next frame | Right or . |
| Go to start | Home |
| Go to end | End |
| Compose mode | Ctrl+1 |
| Perform mode | Ctrl+2 |
| Keyframe mode | Ctrl+3 |
| Zoom Timeline in | Ctrl+= |
| Zoom Timeline out | Ctrl+- |
| Fit Timeline | Ctrl+0 |
| Free Trim | hold Alt while trimming |
| Pick a run of keys | Shift-click a key (from the last key clicked) |
| Add or drop one key | Ctrl-click a key (Cmd on a Mac) |
| Stretch the picked keys in time | Alt-drag the first or last picked key |
| Move the selected block one frame earlier or later | Shift+Ctrl+Left, Shift+Ctrl+Right (with the Timeline focused) |
| Move the selected block one track up or down | Shift+Ctrl+Up, Shift+Ctrl+Down (with the Timeline focused) |
| Say the Playhead time | Alt+T |

### Draw and Paint

| Action | Keys |
|---|---|
| Paint | B |
| Smudge | S |
| Erase | E |
| Layers panel | L |
| Smaller or larger brush | `[` and `]` |
| Fit canvas | 0 |
| Pan | hold Space and drag |
| Undo, Redo | Ctrl+Z, Shift+Ctrl+Z |
| Deselect | Ctrl+D |
| Finish | Enter or Escape |
| Previous or next frame (Flipbook) | Left or `,`, Right or `.` |
| Eyedropper loupe | hold Alt, or touch and hold |
| Reset canvas rotation | R |
| Nudge the Transform 1 pixel | arrow keys |
| Nudge the Transform 10 pixels | Shift+arrow keys |
| Turn the canvas | two fingers, or Shift+drag with Space held |
| Repeat Undo or Redo | hold the button |

On a touch screen, a two-finger tap undoes and a three-finger tap redoes (Preferences can turn this off).

## Keyboard and screen readers

Everything can be done without a mouse. Tab and Shift+Tab move through the controls in reading order, and a ring shows where focus is. Escape closes a menu, a popover or a dialog and puts focus back where it was; Enter runs the focused control.

- **Menus:** F10 or Alt opens the menu bar. Left and Right move across it, Up and Down through a menu, Right opens a submenu, Escape steps back. Press A to open the Create menu and the arrows to choose. A right-click menu takes the same keys: the arrows, Enter, Escape, and a letter to jump to a row.
- **Popovers** (Content Options, Create, Stage Options and the like): Up and Down move through the rows, Home and End jump to the first and last, Escape closes.
- **Dialogs** keep Tab inside themselves and give focus back when they close.
- **The Timeline** is one labelled region ("Tracks"). Focus it with Tab, select blocks with Ctrl+A or Tab through their commands, then move the selected block: Shift+Ctrl+Left and Right by a frame, Shift+Ctrl+Up and Down by a track. Each move is spoken, as in "Text, track 2 / 3, frames 5 - 28". Alt+T says the Playhead time.
- **Sliders** (brush size and opacity) take Up and Down for 1%, Shift for 10%, Home and End for the ends, and report their value.
- Icon-only buttons are named after their tooltip, in the language of the interface. Notices are read out as they appear.
- If your system asks for reduced motion, the reveal, the popover and menu transitions and flick momentum stop.

## Troubleshooting

**The app says Engine offline.** The engine service saves and opens movies. Start the app with `./formmorpheus`, or check that port 9494 is free. In the desktop app the engine starts itself.

**A video will not import.** The browser has to be able to decode it. Convert it to H.264 in an MP4 or to VP9 in a WebM and try again.

**Export has no sound in QuickTime.** MP4 sound falls back to Opus when the browser has no AAC encoder, and QuickTime does not play Opus. Export MOV, or use a browser with AAC.

**ProRes or HEVC are greyed out.** FormMorpheus found no ffmpeg. Open Preferences, Video Tools and choose Download ffmpeg, or install your own. See Engine formats.

**A GIF is huge.** Lower the colors, the size or the frame rate in the Export dialog. Very large animated GIFs are decoded whole on import, so a long 4K GIF needs a lot of memory.

**The picture lags after a loop turn.** A full-length video can hold its last picture for about 3 frames, and scrubbing a long clip can take a moment to show the new frame. This is known.

**I lost changes.** Use Edit · Restore Last Recovery Point, or reopen the movie: the undo history is saved inside the `.fmo`. After a crash, the next start offers the recovery copy.

**I cannot find my movies in a file manager on Android.** They are in the app's own folder, which Android hides from every other app. Use File, Share Movie File to put a copy where you like. See Where your files are on Android and the iPad.

**Reset everything.** Preferences · General · Reset All Preferences. Movies and the library are kept.

**Still stuck.** Open an issue at the project page, and say your version (Help · About), your system and what you did.
