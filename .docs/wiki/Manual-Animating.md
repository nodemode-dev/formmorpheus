# Manual: animating

How things move in FormMorpheus: the three modes, the Timeline and its tabs, keys, frame by frame, transitions, scenes and the camera. The long form is "Modes", "Compose", "Keyframes and easing", "Perform", "Scenes on the Timeline" and "Camera" in `docs/MANUAL.md`.

## The three modes

A switch in the Timeline's top row, also in the View menu.

| Mode | Keys | Dragging a block on the Stage |
|---|---|---|
| Compose | Ctrl+1 | moves, scales and turns it as a plain edit; on a block with keys, its whole motion |
| Perform | Ctrl+2 | plays the movie and records your gesture as keys |
| Keyframe | Ctrl+3 | writes keys at the Playhead for the change you make |

Switching to Frames from Compose starts you in Keyframe.

## Compose

- Click a block to pick it; Shift, Ctrl or Cmd adds; **Multi-select** (Shift+M) makes every click add; drag an empty area to box select.
- Drag a block along its track to move it in time, or to another track. Drag an edge to trim; hold Alt for Free Trim, which ripples the neighbours.
- **Split at Playhead** (Ctrl+B), **Duplicate** (Ctrl+D), **Duplicate After** (Alt+Ctrl+D), **Fill Duration** (Alt+Ctrl+F), **Group** (Ctrl+G), **Ungroup** (Shift+Ctrl+G), Delete or Backspace.
- **Cut, Copy, Paste** (Ctrl+X, Ctrl+C, Ctrl+V) take every picked block, or the one part picked inside a group, which stays in its group. Paste is at the Playhead on the active track; blocks from several tracks keep their tracks and distances (v1.2.0).
- Right-click a block for cut, copy, paste, duplicate, opacity, volume, rename, highlight color, blend mode, mask, invert, reverse keyframes, convert to Flipbook, group, track options, delete and **Arrange** (Bring to Front, Bring Forward, Send Backward, Send to Back). The track at the top is in front. A right-click on an empty part of a track starts with **Paste at Playhead**.
- Content options: opacity, 26 blend modes, clipping, alpha and luminance masks, highlight colors.
- Shift-drag a corner keeps proportions; Shift-drag a side node scales the whole from one side; Ctrl-drag a side node skews (Shift steps 15 degrees).
- With several blocks selected the box around them has the same handles, in Compose, Keyframe and Perform (v1.13.1). In Keyframe each block gets its own Move key, in Perform its own take.

## Keyframe

Pick a block, press Ctrl+3, set the Playhead and change the block: a key is written on a lane under it.

- **Move** and **Scale** keys from the Stage; live filters (Opacity, Gaussian Blur, Sharpen, Noise, Hue Saturation Brightness, Lens Blur) from the block's card; **Volume** keys for sound.
- **Easing** of the span that leaves a key: Linear, Ease in, Ease out, Ease in and out, Hold.
- A value typed in Properties on a block without keys starts its Move keys at the Playhead, as a drag does (v0.87.0).
- **Warp**, **Distort**, **Mesh** and **Bones** are effects: on the Action menu in Keyframe mode under Filter (the Deform group), in **Add Effect**, and in the Build panel's **Layer FX**; each drag writes a key. Since v0.96.0 their cards open from every Timeline view (in Channels, Graph and Schematic on the tab strip), a strong bend no longer leaves white lines along the mesh, and **Bone color** on the Bones card sets the skeleton's color on the Stage (**Accent** goes back to the theme's). Since v0.97.0 the Warp and Distort cards have **Mesh lines**: a grid in a colour you pick, 16, 32 or 64 cells across, drawn on the picture before the bend so it follows it, in exports too. Since v1.7.0 Warp and Distort also go on a group or layer picked inside a group, not only on the whole group. A group and what is inside it cannot both have one: a question says where it is already, and **Remove and Add** moves it in one undo step.
- **Mesh** (v1.9.0): a net of points over a drawing, a picture, a video, a text, a shape, a group or a part of one. It bends the picture and never changes the drawing. It is where Warp is: Action menu, Add Effect, Layer FX.
  - **Contour** makes the net while the picture lies at rest. **Auto-Trace** draws the outline from what is not transparent, with **Detail**, **Concavity**, **Uniform**, **Alpha** and **Padding**. **New Contour** is for clicking the outline yourself, and what lies outside it is hidden unless **Show What Is Outside** is on. A click adds a point inside, the next click joins its point to it with an edge that the triangles keep, and Esc ends that. Alt-click takes a point out, Ctrl-click (Cmd on a Mac) a drawn edge. **Generate Points** (**Generate** before v1.10.0) fills in points, **Clear Inside** takes them away, **Reset Contour** starts over.
  - **Straight lines** (v1.10.0) cut the picture into boxes, with a point wherever two cross and where one meets the outline. **Add Horizontal** and **Add Vertical** put one in the widest gap, **Generate Lines** lays up to 16 of each: **Even**, **Square** or **By Shape**. Drag a line or type its **Position**, drag a crossing to move both, Alt-click or Delete to take one out. In Deform a click on a box or a line picks all its points, and the lines stay straight from point to point.
  - **Deform** moves, turns and sizes one point or several together, on the Stage or with typed values, and writes keys at the Playhead for the picked points. **Key Selected**, **Key All** and **Reset Points** do as they say, and Perform mode records a drag. **Smooth Bends** off leaves every triangle flat.
  - **Outlines stay clean** (v1.15.0). The picture runs on smoothly from box to box. In a Vector drawing or a shape the paths themselves bend and the lines are drawn along them, so an outline keeps its width and stays sharp at any size. With text, a placed picture or a live group in the drawing, with bones on it or with Smooth Bends off, it bends as a picture, as painted drawings and photos do. **Warp** and **Distort** bend the paths too, and all three do so in a group of Vector drawings and shapes (v1.15.1).
  - **Keep Line Width** (v1.17.0) on the Mesh, Warp and Distort cards does it for what bends as a picture: a Drawing, a Flipbook, an image, text or a mixed group. The lines are found in the picture and drawn again along the bend, as wide as they were. It is best with clean lines, and not there for videos and blocks with bones.
  - **Nothing beside it is cut off** (v1.17.0). What you draw beside the box of a Mesh later stays whole, as it does beside a Warp or Distort. Only an outline you traced or drew hides what lies outside it.
  - **Influence Neighbors** (v1.11.0) in Deform takes the points round the picked ones along, less the farther away they are. **Radius** is a share of the net's longer side, and the pull lets go **Linear**, **Smooth** or by a **Custom** curve with two handles. The Stage tints the ground it covers and fills every point by its share. Points taken along get keys of their own.
  - Every point has rows of its own in Channels and the Graph. With bones on the same block the Mesh bends the picture first, so its points ride on the bones.
- A picture larger than the movie's frame bends whole with Warp, Distort, Mesh and Bones (v1.9.0). It was cut at the size of the frame.
- **Bones** (v1.4.0): a card with three parts, which you drag by its title. Since v1.8.0 each part begins with **Bone**, and what stands below is for that bone.
  - **Rig**: **Add Skeleton** lays a **Person** or a **Chain** into the picture and puts its joints in the middle of the limbs; **Draw** adds bones by hand; **Move Joints** moves them while the picture stays. A picked bone has a **Name** and a **Parent**. **Delete bone** and **Bone color** are here too.
  - **Pose**: drag a bone to turn it or its tip to pull the bones before it along; Shift on a tip makes it longer. What a bone does by itself is here since v1.8.0 (it was in Rig): **Keeps Its Own Angle**, **Turn Limits**, **Stretch**, **Squash** (gets shorter and thicker when it is pushed together, v1.6.0), **Turns With** (follows another bone's turn), **Reaches For** (a foot stays while the body moves) and **Springs** (hair and tails swing without keys). **Save Pose**, **Flip Pose** and **Reset pose**. **Smart Pose** ties the other bones to the turn of one.
  - **Binding** (v1.6.0, before it **Weights**) is set bone by bone since v1.8.0: pick the bone, tick the drawings, layers or shapes it moves, pick the way it holds them, and go on to the next bone. Every bone keeps its own ticks and its own way. At first the ticks show what the bone runs through. **Weights** blends at the joints, **By Point** gives the nearest points to the bone alone, **Mesh** lays a mesh of its own with as many **Polygons** as you set, **Rigid** moves what is ticked in one piece, which plays fastest. Where several bones hold one drawing, one with Rigid or By Point keeps the part nearest to it; the number beside the row (**+2**) counts the others, and a press on it gives the drawing to the picked bone alone. **All Bones** sets the way of every bone that has none of its own, and **Reset Binding** gives a bone what it runs through again. **Skin mesh** is here too (it was in Rig). **Strength Area** is the light area around a bone: drag its edge on the Stage, or the slider.
  - In a group every drawing bends by itself. Groups that got their skeleton before v1.6.0 bend as one picture, as they did, until **Drawings Bend One by One** is ticked in Binding. The list has the names and the order of the Layers panel (v1.7.0).
  - In a Vector drawing every shape bends by itself, so an arm leaves the body behind it alone. In a drawing made of pixels every layer does (v1.6.0), and lines and colors on layers of their own stay together; within a layer bones follow what is painted, not the gaps between. A drawing that got its skeleton before v1.6.0 bends as one picture until **Layers Bend One by One** is ticked in Binding.
  - The brush paints weights on the top drawing, layer or shape under it that the bone holds. The small brush beside a row, or Ctrl-click on the Stage, shows and paints that one alone.
  - A block can hang on a bone: right-click it, Transform, **Parent**.
- **Loops** (v1.3.0): right-click a key, **Loop**. The keys before it play again until the next key or the end of the block, and follow when you change them.
  - **Loop: Repeat** starts over each time, **Loop: Additive** starts each pass where the last one ended (a step becomes a walk), **Loop: Back and Forth** plays backward and forward.
  - **Loop Options** sets the start: the first key, a number of frames before the key (relative) or a fixed frame (absolute). Several picked keys of a lane are the part that repeats. In the Graph, drag the tip of the loop's arrow.
  - **Write Loop as Keys** turns the passes into keys; **Remove Loop** ends it.
- Content, **Keyframe tools**: Reverse Keyframes, the loop commands, Turn Along Motion Path and Thin Keys.

## Perform

Pick a block, press Ctrl+2 (the banner says Ready), press on the block and drag: the movie plays and your motion becomes keys at the movie's frame rate. Lift to pause, drag again to continue. One Undo removes the take. A corner records the scale of each axis (Shift keeps the proportions), a side a stretch, and a side with Ctrl or Cmd held the skew (v1.6.0). The gear in the banner has **Motion filtering** and **Roll sensitivity**.

## The Timeline's tabs

| Tab | Keys | What it shows |
|---|---|---|
| Channels | Alt+1 | The frame grid: the blocks and key channels of the active, ticked and picked layers. The arrow before a channel such as Move and Scale opens a row for each of its values, with keys of their own (v1.6.0) |
| Sequencer | Alt+2 | Every layer's blocks on a time ruler, with sound, markers, scenes, transitions and the Camera lane. In Perform and Keyframe every block shows its key lanes, those inside opened groups too; the arrow beside a group's name folds and opens it, at any depth (v1.5.0) |
| Graph | Alt+3 | The curves of the picked block, or of the part picked inside a group (v1.5.0). Delete, Copy and Cut act on the keys picked there, and a right-click on a key has Easing, Cut Keys, Copy Keys, Paste Keys and Delete Key |
| Schematic | Alt+4 | Who follows whom, as nodes; **FX** switches to the effect order of each block, and **Parent** to which layer moves with which, by the names of the Layers panel: drag a layer onto another to make it follow (v1.12.0) |

Moving around: the wheel scrolls tracks, Shift+wheel moves in time, Ctrl+wheel zooms time, Alt+wheel changes the track height. Ctrl+=, Ctrl+- and Ctrl+0 zoom and fit, in Channels too since v1.0.5, which zooms out to the whole movie and loops playback in the frames you see; Z zooms to the selection, Shift+Z to the loop range. Since v0.88.0 the Timeline also has drag bars across and down, a pen slide on the ruler scales time, and a strip at the right edge sets the track height.

## Blocks in the frame grid (v1.2.0)

- Right-click a block for its own options: Edit Drawing (or Edit Flipbook, Show Its Layers), Cut, Copy, Paste, Duplicate, **Delete Content**, Split at Playhead, Add Effect, Save Clip and **More**. The options of its layer, **Delete Layer** among them, are in the **Layer** submenu at the bottom.
- A right-click on one of several picked blocks keeps them all picked, and Cut, Copy, Duplicate and Delete Content take them all.
- Right-click an empty part of a layer for **Paste** and the layer's options. On a touch screen, press and hold.
- Schematic has Cut, Copy, Paste, Duplicate and Delete Content on a block's menu too, and Paste on its empty part; so has the empty Stage.

## Keys in the frame grid

- Click a key to pick it and go there. Ctrl-click adds or drops one, Shift-click picks a run, drag from an empty spot to lasso.
- Drag picked keys to move them; Alt-drag the first or last picked key to stretch them in time.
- The easing buttons in the bar set the picked keys' easing. Right-click for Easing, Cut Keys, Copy Keys, Paste Keys, Reverse Keys, Save Action and Delete Key.
- **Insert Keyframe** (F6), **Remove Keyframe** (Shift+F6), **Blank Keyframe** (F7), **Insert Frame** (F5), **Remove Frame** (Shift+F5).
- Alt-drag a block's right edge to retime it, so its keys and drawings stretch.
- Point keys on a Vector drawing's Points rows pick with the other keys (lasso, Shift, Ctrl, or a Points row's name), move and stretch with them in one Undo step, and copy and paste onto a path with the same number of points (v0.89.0).
- A folder has its own row in Channels and the Sequencer, in its Folder Color; click it to fold its layers away (v0.89.0).
- A Vector drawing with keyed style colors has a **Palette** lane, with a red, green and blue channel per style, shown in the interface language (v0.89.0).

## Copying keys (v1.5.0)

Keys and blocks have a clipboard each. **Copy Keys**, **Cut Keys** and **Paste Keys** are for keys, **Copy**, **Cut** and **Paste** for blocks. Copy Keys and Paste Keys are on the menus of keys, key lanes, blocks and layers, inside groups too.

- Copy Keys takes every picked key, on any number of blocks, layers and groups. With no key picked it takes all keys of the picked block, and of everything inside it when it is a group.
- Paste Keys puts the first key at the Playhead and keeps the distances. The keys of one block go on the picked block. The keys of several go back on their own blocks, or on the block of the same layer that plays there.
- With another character's group picked, each part takes the keys of the part with the same name. With as many blocks picked as were copied, they go on those in order.
- Keys with no block to go on, or only a locked layer, are left out, and a note names them.
- With keys picked, Ctrl+C, Ctrl+X and Delete act on the keys; after a click on a block, the Stage or a layer they act on the block. Ctrl+V pastes what was copied last, and the Edit menu says which.
- K, Shift+K, Alt+K and the easing keys act on the part picked inside a group.

## Frame by frame

While a Vector drawing is open, the bar shows **New Frame** (Alt+F7), **Duplicate Frame** (Alt+F6), **Delete Frame** and the interval (1s to 4s: on ones to on fours). Onion skin shows the drawings around this one. See [[Manual-Drawing]].

## Transitions

Where two blocks touch on one track: right-click the second, **Time**, **Transition**, then Crossfade, Dip to Color, Wipe or Push (or None). Wipe and Push take a direction; the Frames field sets the length (2 frames or more). Inside a group, the **Group Transition** commands and the Camera tab's tiles act on the cut nearest the Playhead.

## Scenes on the Timeline

Scenes cut one movie into named stretches, shown as cards in the scene strip. **New Scene at Playhead** makes a cut. Each card's menu has Go to Scene, Rename Scene, Focus on Scene, Duplicate Scene, Move Scene Earlier and Later, Add Empty Scene After, Delete Cut, Keep Content and Delete Scene and Content. Movie, **Scenes** has the same commands. Content, keys, camera keys, markers, subtitles and scene effects travel with their scene.

## Markers and loop range

Add Marker at Playhead (M), Previous and Next Marker (Alt+, and Alt+.), Add Markers on Beats, Delete Markers. Set Loop Start and End at the Playhead with Alt+I and Alt+O; Clear Loop Range in the Movie menu.

## The camera

Turn on **Camera mode** (the camera button in the Timeline's top row, or the Camera tab). Drag the camera frame to pan, a corner to zoom, the round handle to turn; each drag sets camera keys.

- **Camera moves** (Camera tab, or Movie, **Camera Moves**): Push In, Pull Out, Pan Left and Right, Tilt Up and Down, Push In on Selection, Whip Pan, Slow Drift, Shake and Reset Camera Here, each 0.5, 1, 2 or 4 seconds long, one undo step.
- **Depth**: every track has a step from Far background to Close foreground. Right-click a track name, **Depth**, or use the Camera tab. **Spread Tracks by Depth** and **Flatten Depth** are in the Movie menu.

Related: [[User-Manual]] · [[Manual-Screen-and-Panels]] · [[Manual-Menus-and-Shortcuts]]
