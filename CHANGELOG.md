# Changelog

Versions are `v*.*.*` with dots. Dates are US Eastern. Each section is written for the person using FormMorpheus; the reasons behind a change are in the `HASHOUT_LOG.md` beside the code.

## 1.17.0 · 2027-01-01

- **Keep Line Width for painted drawings.** A new switch on the Warp, Distort and Mesh cards keeps the lines of a Drawing, a Flipbook, an image, a text or a mixed group as wide as they were while the picture bends, as Vector drawings have had it since 1.15.0. The lines are found in the picture and drawn again along the bend, with their sharp corners. Warp and Mesh can be used together with it, and Mesh lines too.
- **No more lumps without it either.** A painted outline that is pulled far is one smooth curve now, and its edge is sharper where the picture is stretched. Before, it came out in short straight pieces.
- **A Mesh no longer cuts off what you draw later.** A shape drawn beside the box of a Mesh vanished, or flew off to the side, as soon as a point was moved. It stays whole where it is, as it does beside a Warp since 1.15.1.
- **A shape that reaches into the box of a Warp, Distort or Mesh** is not torn or dragged away. In a Vector drawing it stays as it is when it lies mostly outside; in a painted picture what goes on across the edge is taken along softly.
- **Show What Is Outside** on a Mesh no longer folds the shapes beside the outline over themselves when a point is pulled far.

## 1.16.1 · 2027-01-01

- **Undo works on the Flipbook strip.** In the Raster Studio, Ctrl+Z and the Undo button take back what you did on the strip or the Timeline as well as your strokes, in the order you did it, and Redo brings it back. Before, they knew only the strokes of the open frame. A step painted on another frame opens that frame. Ctrl+Z also works right after you ticked a box or moved a slider.
- **Play on the Flipbook strip plays the sound**, with the Timeline on or off. The frames go by the clock of the sound, so the two stay together.
- **QuickShape works with every brush.** Ink and watercolor brushes such as Rollerball, Fountain and Sumi never snapped to a shape, with the pen or the mouse. A box with corners drawn in a hurry becomes a box now, not a shape with five or six corners.
- **Settings, Prefs shows your choice at once.** The pills, such as Pen, Pen and mouse, Off, and the numbers of the sliders changed only after you closed the card and opened it again.
- **A half-clear shape, drawing or group inside a group fades as one picture.** With its opacity below 100 percent, the fill showed through the line and lower layers through upper ones.
- **Warp and Distort on an empty Vector drawing** bend what you draw in it later by its paths too, with clean outlines.

## 1.16.0 · 2026-12-31

- **Colors under the lines.** In a Flipbook, **Add Reference Fill Track** in the menu of the track with your lines makes an empty track below it with the same frames. Fills on it stop at the lines above and run on beneath them, so no gap shows. **Add Reference Fill Layer** does the same with the layers of one drawing. **Reference for Fills** sets or ends it for tracks and layers you have already; a group of layers can be the reference too.
- **Duplicate without Drawings** in a Flipbook track's menu: an empty track with the same number of frames, each as long as before.
- **A Playhead to drag on the Flipbook strip.** Its handle scrubs the frames in view, inside held frames too, and the other tracks follow frame by frame. Click a number on the ruler to go there.
- **Split Content with Drawing** and **Split Content without Drawing** cut a held frame at the Playhead. They are two buttons beside Next drawing, where Add frame now is as well, and two rows in a held frame's menu.
- **Brushes and Drawing Layers float** as the Color panel does: drag them off by the grip, and they stay open while you paint. Double-click the grip to dock them.
- Adding or duplicating a Flipbook's last frame opens the new one, and undoing a split goes back to the frame at the Playhead.
- A click on a track's name on the strip opens that track, and a track you drag to another place stays the open one.
- In Arabic the frame strip runs from left to right, as the Timeline does. It started out of view before.

## 1.15.1 · 2026-12-30

- **Warp and Distort keep outlines clean too.** In a Vector drawing or a shape they bend the paths themselves, as a Mesh does since 1.15.0, and the lines are drawn along them. No more lumpy corners, and no outline that is thick on one side and thin on the other.
- **Warp, Distort and Mesh on a group** do the same for every Vector drawing and shape in it, also in groups inside the group. A group that holds a photo, a painted drawing or text as well still bends as one picture.
- **No more white area cut out of what lies beside.** The empty part of a Warp's or Distort's box wiped out other shapes of the same drawing or group where a node was pulled over them. Now they stay whole, for pictures as well.
- The Warp's lines on the Stage are drawn as smooth curves.
- A Vector drawing with a Warp or Distort plays about seven times faster.

## 1.15.0 · 2026-12-30

- **Outlines stay clean when you animate a Mesh.** In a Vector drawing or a shape the paths themselves bend now, and the lines are drawn along them. An outline keeps its width however far you pull a point, a line or a box, and it stays sharp at any size. Before, the Mesh bent a picture of the drawing, and its outline came out lumpy, thick in one place and thin in the next.
- **Smooth Bends is smooth all the way.** The picture runs on from box to box without creases, for painted drawings, photos, text and groups too. It still goes through every point where you put it, so poses you keyed stay as they are; only the bend between the points looks rounder.
- A pull on one of two points that stand close together no longer throws the picture far past it.
- Points that are turned and sized together carry the picture between them exactly.
- A Vector drawing or a shape with a Mesh plays faster, since no picture of it has to be made for every frame.

There is no version 1.14.0.

## 1.13.1 · 2026-12-29

- **Several selected blocks scale, stretch, skew and turn together in every mode.** The box around them has the handles the box of one block has: corners scale freely and keep the proportions with Shift, sides stretch, a side with Ctrl skews, and the round handle turns. In Keyframe each block gets a key at the Playhead, and in Perform each records its own keys. Before, only a move could be keyed, and Compose had no free scale.
- Blocks that follow another layer, or sit under a turned or stretched one, stay in step with the box. Before, they went off to the side.
- Scaling freely or stretching a block that has Move keys no longer makes it huge in Compose.
- Pulling a side of a flipped block in Compose stretches it. Before, the block collapsed and turned back over.

## 1.13.0 · 2026-12-29

- **No gap between a line and its fill.** The Fill tool and Auto Fill fill a shape up to the middle of its lines, so nothing shows between the two when you stretch, squash or recolor it. A shape you filled before keeps its old edge: delete that fill and fill the shape again.
- The Fill tool also fills shapes that run over the edge of the page and shapes drawn with the Blob Brush.
- **The Blob Brush has the options of the Vector Brush:** Preset, Brush Style, New Style, Steadying, Taper, Auto Close, Auto Fill and Snap. It starts as plain as before. Selection picks its line and its fill together.
- Auto Fill ticks Auto Close as well, since only a closed line can be filled.
- **Round caps stay round** when the Width tool changes a stroke, and so do Square caps and the Corner setting. Before, the first width point made every end flat for good.

The vector tools have more fixes that came with their last two versions:

- Undo after typing in two texts takes back only the last one.
- A gradient mesh is smooth at any zoom, with round shapes round and corners sharp.
- Simplify keeps arcs curved and corners sharp. Outline Stroke and Offset Path keep circles in place.
- Clean Up removes stray points, unpainted objects and empty type. It did nothing before.
- Drawing in the Inside mode goes inside the selected shape.
- Copies keep their weave, their colors and their threaded text, and art pasted into another drawing brings all it needs along.
- 3D effects and Create Outlines keep every color of a text.
- Gallery effects such as Fresco and Plastic Wrap look the same at every zoom and in exports.

## 1.12.0 · 2026-12-28

- **Parent, a third view in the Schematic** beside Stage and FX. It shows which layer moves with which, as Transform, Parent sets it, and every node has the name its layer has in the Layers panel.
- **Drag a layer onto another to make it follow that one,** several picked ones together. Drag its left dot to an empty place and it follows nothing.
- **Groups open in the Schematic** to show how their parts hang together, and a block with a skeleton opens to its bones, so a hat can be dropped on the head.
- **Transform, Parent lists layers by their names** instead of a row of the same words.
- Double-click a node in the Schematic to rename it. It did nothing before, in Stage and FX too.

## 1.11.0 · 2026-12-28

- **Influence Neighbors in a Mesh.** Pull a few points or boxes and those round them go along, less the farther away they are. It works when you move, turn or size, with typed values and in Perform mode.
- **Radius** sets how far it goes. The Stage shows the ground it covers and how much of the pull each point gets, before you drag.
- **Linear, Smooth or Custom** sets how it lets go. Custom is a curve with two handles.
- A net of many boxes bends more smoothly.
- After you tick a box or move a slider on the Mesh or the Bones card, Undo, Delete and the other shortcuts work at once. A number you typed there counts as soon as you press on the Stage.

## 1.10.0 · 2026-12-28

- **Straight lines in a Mesh.** The Contour part of the Mesh card lays horizontal and vertical lines over the picture, with a point at every crossing, so a net can go by the head, the hands and the legs of a drawing.
- **Add one line at a time, or Generate Lines** for up to 16 of each: evenly, in square boxes, or by the shape of the drawing.
- **Each line is picked, dragged, placed by a number or taken out by itself.** A crossing moves both of its lines. Boxes can be as large or as narrow as you like, and keys you set stay when a line moves.
- **Lines go with any outline:** the box, a traced one or one you drew.
- **In Deform, click a box or a line** to pick all its points. The lines stay straight from point to point while the picture bends between them.
- **Generate** in the Mesh card is called **Generate Points** now.

## 1.9.0 · 2026-12-27

- **Mesh, a new effect.** Lay a net of points over a drawing, a picture, a video, a text, a shape or a whole group, and bend it by pulling the points. The drawing itself is never changed. It is beside Warp and Distort: Action menu, Add Effect and Layer FX.
- **Auto-Trace draws the outline for you** from what is not transparent, with Detail, Concavity, Uniform, Alpha and Padding to set. Or click the outline yourself with **New Contour**, and cut a part out of a picture that way.
- **Points and edges inside.** Click to add points, draw edges that the triangles keep, and let **Generate** fill in the rest. The net can change later without losing the motion.
- **Every point moves, turns and grows,** alone or several together, with keys of its own on the Timeline, in Channels and in the Graph. Perform mode records a drag.
- **It works with bones.** On a rigged block the Mesh bends the picture first and its points ride on the bones.
- **How the two handles of a point go together** is a choice in the Vector Studio: with points picked, **Handles** in the option bar has Straight, Mirrored, Detached and Asymmetric. A double-click on a point switches between Straight and Mirrored.
- **Points and handles are larger** in the Vector Studio and easier to take, and larger still on a touch screen. A press takes the nearest one, a handle no longer jumps to the pointer, and bending a curve no longer breaks its smooth ends.
- **Large pictures bend whole.** Warp, Distort and Bones cut a picture larger than the movie's frame at the size of the frame, even when you had made it smaller.
- Fewer stray pixels at the edges of a bent picture where the graphics card is not used.

## 1.8.0 · 2026-12-27

- **Binding is set bone by bone.** The bone stands at the top. Under it are the drawings, layers or shapes it moves, each with a tick, and the way it holds them: Weights, By Point, Mesh or Rigid.
- **Every bone keeps its own.** Its ticks, its way and its number of polygons are stored with it and come back when you pick it again. Setting one bone never changes another's.
- **One drawing can go with several bones**, each in its own way: an arm that blends at the elbow under a hand that stays in one piece. The number beside a row, such as **+2**, says how many other bones hold it; press it to give the drawing to this bone alone.
- **With Rigid, a click on a drawing on the Stage** gives it to the bone or takes it away.
- **All Bones** sets the way of every bone that has none of its own, and **Reset Binding** gives a bone what it runs through again.
- **The options are in the tabs they belong to.** Keeps Its Own Angle, Turn Limits, Stretch, Squash, Turns With, Reaches For and Springs are in **Pose** now, and Skin mesh is in **Binding**. Rig keeps the drawing of bones, Name, Parent, Delete bone and Bone color.
- **Skeletons you have bend exactly as they did**, also those with a way of binding set for a drawing, until you change something in Binding.
- In Chinese, Rig and Binding had the same name.

## 1.7.0 · 2026-12-26

- **Effects on a layer or group inside a group show on the Stage.** They got their keyframes on the Timeline and changed nothing in the picture. All of them show now, in exports too, and their cards and Stage handles work on the picked part.
- **Warp and Distort go on a part as well.** Pick a group or a layer inside a group and bend that alone. A group and what is inside it cannot both have one: a question says where it is already, and **Remove and Add** takes it off there and adds it here, in one undo step.
- **Lines keep an even width in a stretched Vector drawing.** The outline of an oval was thick at the top and thin at the sides, and changed as you turned it. A drawing whose block has unequal scales looks different now.
- **No dark clouds round ink after Undo.** In the Raster Studio a wet brush, such as Pooled ink, Sumi or Ink wash line, ran into strokes you had undone: grey clouds, straight cut lines and lines turning green.
- **Ink keeps its color.** The rim of a yellow line was brown, and yellow over yellow went orange and red. The rim is a deeper yellow now, and a second line of the same color deepens it only a little. This holds for watercolor too.
- **Binding names what the Layers panel names.** Its list said Group and Drawing for everything in a group. Channels and Layer FX use the same names.
- **Mirror is whole in exports.** On a block with a clear background the mirrored half was cut off.

## 1.6.0 · 2026-12-26

Bones got ways of binding, for each drawing by itself. The manual has a table of them under Bones.

- **Choose how a drawing goes with the bones.** The third tab of the Bones card is **Binding** now. **Weights** blends at the joints, as before. **By Point** gives every point to one bone, for sharp corners and head turns. **Mesh** lays a mesh of its own over the drawing, with as many polygons as you set. **Rigid** hangs a whole drawing, prop or inner group on one bone, with no bending at all.
- **Each drawing, layer and shape its own way.** Pick it in the list, or Ctrl-click it on the Stage: many polygons for a face, Rigid for the hat.
- **Layers bend one by one.** In a drawing made of pixels every layer has its own mesh and its own weights, and in a Flipbook every row. An arm on a layer of its own leaves the body behind it alone, and lines and colors on two layers stay together. Drawings that had a skeleton before stay as they were until you tick **Layers Bend One by One** in Binding.
- **The weight brush paints one thing at a time**: what you picked, or the top drawing, layer or shape under it. It used to give the bone what lay behind as well.
- **Drawings in a group bend one by one**, so a raised arm no longer pulls at the body behind it, and the group plays much faster. Skeletons you put on a group before stay exactly as they were. Tick **Drawings Bend One by One** in Binding to change them.
- **The bone's strength area can be sized.** Pull one of the two dots on the edge of the light area around the bone, or use the **Strength Area** slider, which was called Reach.
- **The weight map hugs the drawing**, up to the outline of each shape, and shows a Vector drawing's weights in full color as it does for pixels. For a group of Vector drawings it covered almost the whole canvas.
- **Clear Painting clears all** of the bone's painting when nothing is picked.
- **Bones squash.** Beside Stretch there is **Squash**: how much shorter and thicker a bone may get when it is pushed together.
- **Move and Scale opens in Channels.** The arrow before a channel shows a row for each value, such as X, Y, the scales and Rotation. Move, stretch, ease, loop, copy or delete the keys of one value alone, and double-click a key to type its number.
- **Perform records stretch and skew.** Drag a side to stretch, or a side with Ctrl held (Cmd on a Mac) to skew, while the movie plays. A corner scales each way on its own, as in Keyframe, so hold **Shift** to keep the proportions.
- **A finger drags keys in Channels** as far as it moves. The grid began to scroll after a frame or two and the key stayed behind.
- **The Raster Studio's brush no longer jumps at the tip** on quick turns.
- **The Pencil and the Blob Brush shoot no lines across the canvas** while you draw.
- **Turning a drawing in the Vector Studio keeps its size.** In a block scaled unevenly it got wider as you turned it, and the turning point moved away.
- **A skewed block with bones, Warp or Distort is skewed once.** The picture was skewed twice and left its box. A movie that has such a block looks different now.
- **A half-clear group inside a group** is half clear with the graphics card too. It was drawn in full.
- **Convert Layers to Tracks** gives each new block the binding and the painted weights of its layer.
- Turned pixel drawings are drawn faster where the graphics card is not used.

## 1.5.1 · 2026-12-25

- **What you painted is kept when you leave.** Strokes in the Raster Studio were lost when you closed the window, opened another movie or chose Close Movie before Finish. They are now written first, also with Save, Duplicate as and New Movie. If they cannot be written, the window stays open and asks.
- **Closing the desktop window no longer drops your last edits.** An edit from the last second or two, longer in a large movie, was still waiting for the automatic save.
- **A hidden block is silent, so check movies that hide a video.** Hiding a video, a sound or a group took its picture away and left its sound. A movie you saved with a hidden video now plays and exports without that video's sound. To hear a video without its picture, show it again and set its opacity to 0.
- **Exports at 23.976, 29.97 and 59.94 fps have every frame once.** Some frames came twice and others were missing, which showed as a small stutter.
- **Keep timing keeps everything on its second.** With a new frame rate, only blocks and their keys moved. Now the camera, markers, scenes, effects, subtitles, the loop range, fades, transitions, Time Remap, Vector drawings, symbols, actions and story panels move too, loops on keys keep their start and their length, and springs swing at the speed they had.
- **You can press Keep timing.** Movie Settings lay over the question about the new frame rate and covered that button.
- **Springs swing on through a cut.** After Split, trimming, Ungroup of a trimmed group or Convert Layers to Tracks, hair and tails started again from rest. A held frame lost the swing it showed, and springs in a turned group hung another way after Ungroup.
- **A hat stays on the head.** A block hung on another block or on a bone jumped away when you grouped it or made it a symbol, and the blocks of a group that hung there fell off with Ungroup.
- **Ungroup leaves the picture as it was.** Blocks jumped back to where they were before the group was moved, turned, scaled or faded, and came late when the group had been trimmed. A looped motion stays right too. When the group had something its blocks cannot take over, a notice says so.
- **Freeze Frame holds the picture you see.** On a moving block it jumped back to the start, and the motion did not go on after it.
- **Split does not play the transition again** at the new cut.
- **A trimmed group shows the same part** after Convert to Symbol, not its first frames.
- **The Speed slider gives the length back.** Dragging it down and up again left a clip with a neighbour shorter than before.
- **A take in Perform ends where playback ends**, on the block, its bones, Warp and Distort. With only a part of the Timeline in view, it ran to the end of the movie and wrote over later keys.
- **Retake works in every movie.** It did nothing once the undo history was full.
- **Lip-sync from Sound follows the sound as you hear it**, also at another speed, reversed or inside a group.
- **A group with Time Remap is silent**, like a block with Time Remap. Its sound ran on straight beside the remapped picture.
- **The microphone goes off when you close Record sound**, also while the system is still asking for it.
- **Renaming during a save** no longer leaves a second movie under the old name. An agent that wants to rename or delete the open movie is told to have it closed first.
- **Duplicate as takes a name with a slash**: Scene 1/2 becomes Scene 1-2. A name that is too long for the disk is refused with a plain message.
- **An HTML page plays at the movie's frame rate.** Movies at 24, 25 and 30 fps ran at about 20. Names of markers and buttons may hold any characters.
- **A damaged picture in a numbered sequence** becomes an empty drawing in its place, and the notice names the file. It ended the whole import before.
- **Exports say what is missing.** ProRes, HEVC, H.264 through ffmpeg and sprite sheets name a video that could not be drawn, as MP4 and GIF did. A picture sequence too large for one zip file stops with a message, where it was called saved and could not be opened.
- **Typed times read as they are shown.** A timecode at 29.97 fps landed frames early, and the Duration field did not take 1m 50s.

## 1.5.0 · 2026-12-25

Keys inside groups work like keys on the main timeline, and keys are copied apart from blocks. The manual has a section on copying keys.

- **The Sequencer shows the keys of every block**, also of the groups and tracks inside an opened group, each under its own block: the picked block's in color, the others' in grey. Pick, move, stretch, ease, loop, reverse and delete them there, across groups and layers at once.
- **Groups inside a group fold and open in the Sequencer** with the arrow beside their name.
- **Copy Keys copies every picked key**, on any number of blocks, layers and groups. With no key picked, it takes all keys of the picked block, and of everything inside it when it is a group.
- **Paste Keys puts them back where they belong**: the keys of several blocks go on their own blocks, or on the block of the same layer that plays there. With another character picked, each part takes the keys of the part with the same name. One Undo takes it all back.
- **Copy Keys and Paste Keys are on the menus of groups and tracks inside a group** as well, in Channels, the Layers panel and the Sequencer.
- **Keys and blocks have a clipboard each.** With keys picked, Ctrl+C, Ctrl+X and Delete act on the keys; after a click on a block they act on the block. Ctrl+V pastes what you copied last, and the Edit menu says which.
- The point keys of several paths are copied and pasted together, along with other keys.
- The Graph opens for a part inside a group, and K, Shift+K, Alt+K and the easing keys act on that part.
- Fixed: a press on a block two groups deep picked the group around it; Move out of group did nothing there; the Camera lane did not show its keys; the Sequencer tab did not close a Graph opened from a key lane; picked keys stayed picked after an Undo had taken them away.

## 1.4.0 · 2026-12-25

The bones are new from the ground up. Open **Bones** on a block in Keyframe mode; the manual has a section on them.

- **Add Skeleton** lays a Person or a Chain into your drawing and puts the joints in the middle of its arms, legs or tail. Drag the joints that are off, or draw the bones yourself.
- **Pull a hand and the elbow bends.** Dragging a bone's tip takes the bones before it along. Shift makes a bone longer, and joints that stand free can be moved, such as the hips.
- **Joints bend round** and no longer pinch at the elbow and the knee.
- **In a Vector drawing every shape bends by itself**, so a lifted arm leaves the body behind it as it is. In a drawing made of pixels, bones follow what is painted and no longer drag the body along across the gap beside an arm.
- **Bones do things by themselves:** turn limits, stretch, turning along with another bone, keeping their own angle, reaching for a point so that a foot stays on the ground, and springs that swing hair and tails without keys.
- **Smart Pose** ties the other bones to the turn of one: a knee that bends as the thigh rises.
- **Save Pose** keeps poses on the card, and **Flip Pose** changes left and right over.
- **Weights** has a brush that gives a bone more of the picture or takes it away, a Reach for each bone, and Moves as One Piece for a head or a shoe.
- **Hang a block on a bone**: right-click it, Transform, Parent. A hat goes along with the head.
- Bones have names, in the Timeline and the Graph too, and the Bones card can be dragged clear of the picture.
- Movies with bones made before look the same as they did.

## 1.3.0 · 2026-12-25

- **Loops for keys.** Right-click a key and open **Loop**: the keys before it play again until the next key or the end of the block, and every pass follows when you change them. **Repeat** starts over each time, **Additive** starts each pass where the last one ended, so a step becomes a walk, and **Back and Forth** turns round. **Loop Options** sets the start: relative to the key or on a fixed frame. Blocks, bones, effects, the camera and point keys can all loop. These replace the three commands that wrote copies of the keys; **Write Loop as Keys** still does that.
- **No more thin rectangles while you draw in the Raster Studio.** With the display scaled to 125% or 150%, faint lines stayed around every piece of the stroke until the next full redraw.
- **Make your own brushes.** The Paintbrush's option bar has **New Brush** and **Brush Options**, and the Vector Brush's has **New Style**. Both show a picture of the brush while you set it up, and both can make one from artwork you drew: select it first. **Keep in My Brushes** and **Keep in My Styles** put your brushes in the lists of every drawing and movie.
- **Brushes and Brush Libraries panels** in the Vector Studio, with FormPath's libraries (Arrows, Borders, Decorative Scatter, Artistic Ink, Bristle Brushes). **Save Brushes...** writes your brushes to a file that opens in FormMorpheus and in FormPath.
- **A line and the fill inside it move together.** The Selection tool took only the one you clicked, so a filled brush or pencil shape came apart unless you dragged a box around it. Direct Selection and Group Selection still pick one part. Where several lines make the shape, double-click its fill to select it with all of them.
- **Fill** gives a Pencil or Paintbrush shape the color itself, so it is one object. **Close Gap** now works on Pencil, Paintbrush and Pen lines too, not only on the Vector Brush's. **Fill gaps** closes the openings you see on a large canvas, where even Large did next to nothing. Without a fill color, the tool now says so.
- **The Paintbrush has FormPath's brushes.** Its **Brush** list in the Vector Studio had only Basic. It now has the eight starter brushes a FormPath document has: 3 pt. Round, 5 pt. Flat, Ink Taper, Leaf Art, Dot Scatter, Star Scatter, Dash Dot Pattern and Round Bristle, in the drawings you already have too.
- **Brush Style on the Vector Brush has the built-in styles from the start**: Tapered, Rough, Calligraphic, Dashed, Zigzag, Wavy, Dots along, Stars, Hearts, Leaves, Diamonds, Flowers, Drops and Mixed shapes. Before, a new drawing offered only Plain until you made styles in the Style Palette. The line shows its style while you draw, and Draw as Paths keeps it.
- FormPath 0.78.0 has all of this as well.

## 1.2.0 · 2026-12-24

- **You see the line as it will be while you draw it.** The Pencil, Paintbrush and Blob Brush show its width, color and brush from the first moment, not a thin line until you let go. A ring at the pointer shows the width before you start.
- **The erasers erase while you drag**, the Stroke Eraser too, with a ring in their size. One drag is one Undo step. The Eraser (Shift+E) now cuts brush lines as well as paths and shapes.
- **A small box shows where a line will snap.** One **Snap** setting (Off, Low, Medium, High) in the option bar serves the Vector Brush, Pencil, Paintbrush and both erasers. It starts at Low and replaces the Vector Brush's Snap reach.
- **Freehand selection.** In the Vector Studio, **Select by: Freehand** on Selection and Direct Selection picks with a loop you draw; **Include Intersection** also takes what the loop only touches. On the Stage, Edit, **Freehand Selection** does the same for whole objects.
- **Auto Drawing.** Draw on an empty frame, or in the middle of a held drawing, and a new drawing starts there. It works in the Vector Studio and in Flipbooks in the Raster Studio. Content, **Auto Drawing** or the button beside New Drawing sets it: Off, Empty Frames, or Empty and Held Frames, which is how it starts.
- A selected brush line shows its middle line on the canvas, and its points with Direct Selection.
- A closed Pencil or Paintbrush line is no longer dented beside its start.
- **A block in Channels has a right-click menu of its own:** Cut, Copy, Paste, Duplicate, Delete Content, Split, Add Effect, Save Clip and more. The layer's options, Delete Layer among them, are in the **Layer** submenu at the bottom. Ctrl-click (Cmd-click on a Mac) picks several blocks; they stay picked, and the menu acts on all of them.
- **Paste with a right-click** on an empty part of a layer, on a layer's name, on the empty Stage and in Schematic, whose blocks have Cut, Copy, Duplicate and Delete too. The Vector Studio's canvas and Objects menus have **Delete**.
- **New Frame-by-Frame Layer is gone from the Layers panel**, because **Vector Drawing** under the plus button does the same. It now runs to the end of the movie in Frames too.
- **Delete and Copy act on what you see.** Delete takes the keys picked in the Graph, the panels on the Board, a saved item in the Library, or the one part picked inside a group, where it could take a whole block out of sight. Cut, Copy and Paste do the same for keys in the Graph and for parts.
- Blocks copied from several layers keep their layers when you paste them.
- **The Vector Studio's tool keys work again** after a dialog, a list or a number field closes, and Delete with nothing selected no longer removes the whole block.
- **Right-click menus work by keyboard**: arrows, Enter, Escape and first letters. With a finger, a submenu no longer runs the entry that opens under it.
- The Raster Studio's frame strip follows the Playhead, inside a held frame too, and the status bar's Undo no longer leaves strokes on the canvas that it took back.

On Android:

- **A file is called saved only once it is saved**, with the name it got. Closing the save sheet no longer counts as saved, and a file that could not be written says so.
- **Preferences, theme and language stay** after the app is closed and opened again.
- **Any FormMorpheus file can be picked.** Android's file picker greyed out `.fmo`, `.psd`, `.abr`, `.brush` and font files.
- **Easier with a finger.** Keys, handles and edges on the Stage, the Timeline, the frame grid and in Draw and Paint are taken from further away. A mouse and a pen are as exact as before.
- The field you type in stays above the on-screen keyboard.
- On phones and small tablets the menus, the Timeline's bar with Play, and the Layers buttons are no longer cut off, and the Vector Studio's panels start as icons so they do not cover the canvas.
- Home has **Save to Files...** for movies. Settings and windows that cannot work on Android, such as folder paths, are gone.
- AI Voice, Subtitles, Media and Preferences offer only what works on Android, and say what to do instead where something needs a computer.
- The build of the Android app no longer stops when a download server is busy.

On the iPad:

- A save can take as long as you like; after ten minutes the app said it was not saved. Several files are asked for one after another, and a file that could not be saved says so.
- Export and Preferences say where your files are: in Files, On My iPad, FormMorpheus.

## 1.1.3 · 2026-12-24

- **The Vector Studio shows only what is at the Playhead.** With the Playhead before or after the picked drawing's block, that drawing no longer stays on the canvas. A note says so, and **Go to Drawing** moves the Playhead to it. The other drawings under the Playhead show as they do on the Stage, and a click on one opens it.
- While its drawing is out of sight, Delete no longer removes the whole block.
- The note over the canvas, also the one for a hidden or locked layer, no longer has its button behind the drawing panels.

## 1.1.2 · 2026-12-24

- **Fill and Stroke in the Vector Studio's Properties panel open a pop-up** with Swatches and Color, over the panel, as in FormPath. With the drawing panels collapsed, a click on them did nothing before. The Stroke label opens the stroke options the same way.
- Escape closes the pop-up first and keeps the shape selected. In a swatch's dialog, Escape no longer closes the panel behind it.

## 1.1.1 · 2026-12-23

- **The title bar moves the window again** on Windows and Linux. Drag any empty part of it, the gaps between the buttons included; double-click it to maximize or restore.

## 1.1.0 · 2026-12-23

- **Tahoma2D and OpenToonz projects open here.** File, Import Tahoma2D or OpenToonz Project..., or drop the project folder or a `.zip` of it on the window. Each scene you pick becomes a movie in your library. Vector levels come in as Vector drawings you can edit, with their line widths, fills and palette colors; raster levels as Drawings and Flipbooks. Sub-scenes, pegbars, linked columns, motion, depth, camera, masks, folders, blends, blur and sound come along, and a list at the end names what could not.
- **The Vector Studio no longer adds an empty layer.** With a sound, a painted drawing or anything else that is not a Vector drawing picked, the Vector switch says so and stays where it is, as Raster does. Neither switch jumps to another layer any more.
- **Vector Drawing is under Add new** in the Build panel's Create tab.
- **The Layers panel's + opens the Add new list**: Drawing, Vector Drawing, Flipbook, Text or an empty layer.
- A new block goes on the picked layer when that layer is empty, instead of leaving it empty and adding another.

## 1.0.8 · 2026-12-23

- **The browser's right-click menu stays away everywhere** (Back, Refresh, Save as, Print). 1.0.7 still opened it on sliders, checkboxes and colors, on the start picture, and anywhere while text was selected. A right-click in the terminal offers Cut, Copy and Paste again, text fields keep theirs, and FormMorpheus's own right-click menus work as before.
- **Refresh, Back and closing the window no longer end a take unasked.** While Record sound or a Perform take is recording, F5, Ctrl+R, Ctrl+Shift+R, Alt+Left (Cmd+R, Cmd+Shift+R and Cmd+[ on a Mac) and a mouse's Back button no longer reload or leave the page, and closing the window or choosing Quit in the macOS menu asks first. A take that has just ended is written to the movie before the window closes. Commands of FormMorpheus on those keys still work.

## 1.0.7 · 2026-12-23

- **Selected Object Styles.** In the Vector Studio, the Style Palette shows the styles on the stroke and fill of the objects you select, above the document's own. Click one to change its settings, such as Line boil.
- **Apply to Stroke and Apply to Fill light up** where the selection has the picked style. Click a lit one to take the style off; the separate Remove buttons are gone. Patterns can now be taken off a fill too, and styles work on a selected group.
- A pattern given to a fill covered with stamps now replaces the stamps instead of hiding under them.
- **No more lag with a long Flipbook in the Sequencer.** Playing, scrubbing, right-clicking and switching to the Sequencer are as quick as in Channels, with an empty Flipbook or a drawn one.
- Zoomed out, a Flipbook's block shows whole drawings along its length instead of thin slices of each.
- In the desktop app, the web page's own right-click menu (Refresh, Save as, Print) no longer opens over the app's menus. Text fields keep theirs.

## 1.0.6 · 2026-12-23

- **Double-click a Drawing or Flipbook on the Stage** to open it in the Raster Studio, as a Vector drawing opens in the Vector Studio. It works inside a group too, and from the Vector Studio.
- **Edit Drawing** is on the Layers panel's right-click menu for a painted Drawing, and Edit Drawing or Edit Flipbook for one inside a group. The bar over the Stage in Frames has the same button.
- **No empty strip in the Raster Studio.** With the Timeline on, the Build panel starts at the window's edge; the Stage's tools had left their space behind.
- The picture in the Raster Studio fits again when a panel opens beside it or the Timeline is dragged. If you zoomed or moved it yourself, it keeps its size and stays centered.

## 1.0.5 · 2026-12-22

One workspace for drawing, painting and animating, and three reports from the tester.

- **Stage, Vector and Raster studios.** A switch in the title bar (Alt+Shift+1, 2 and 3) changes the tools and leaves the Timeline, the Layers panel and Properties in place. Pick another drawing and the studio goes on to it; there is nothing to finish first.
- **Paint over the Timeline.** Draw & Paint now sits over the Timeline instead of covering it. The Playhead moves a Flipbook from frame to frame while you paint, Play plays the movie with what you painted, and the rest of the movie shows under and over the picture. **Timeline** and **Movie** in its bar turn these off. Drawings and Flipbooks inside a group can be painted too.
- **Layer FX show in the Vector Studio** while the drawing is open, with its opacity, blend mode and mask. The **Effects** button beside Done turns them off and on.
- **Rasterize...** turns a Vector drawing, text, shape, picture or group into a Drawing, or a Flipbook when it changes over time. **Preserve Layer FX** keeps the effects live, with their keys.
- **Groups inside groups.** Group takes only the layers you picked, and inside a group it makes a group in the group, which moves and is keyed on its own. Before, it wrapped the whole outer group, and layers you had not picked went along.
- **Channels zooms out to the whole movie**, with zoom and fit buttons, and playback loops in the frames you see, as in the Sequencer.
- **Drawings in a group open from every menu.** Edit Drawing and Edit Objects in the Vector Studio work on them, also when every object is hidden. The layers above the drawing stay above it while it is open.
- **Hiding or locking the layer of an open drawing** works the same in a group and out of one: the Vector Studio stays open and says which layer it is, with a button that undoes it.
- formvector 0.4.0, which holds the easing, keyframe, playback and effects code as parts other Form apps can use.

## 0.99.1 · 2026-12-22

- **Line boil is keyed for each object.** Boil Start and Boil Stop act on the selected objects, so in one drawing each object starts and stops at its own time, with its own styles, as points are animated. Each keyed object has its own channel with its name, such as Mouth · Line boil. With nothing selected the buttons act on the whole drawing, as before, and movies with such keys play as they did.
- An object whose first key is a Stop boils up to it when its style has Line boil ticked. Before, it was still from the start.
- **Clicking a clipping mask picks the mask.** With a tongue clipped inside a mouth, a click anywhere on the mouth's lip now picks the mouth. Before, the inner half of the lip picked the hidden tongue and the outer half picked nothing. The tongue is still picked where it shows.
- A line more than 80 pt wide can be picked out to its edge.
- formvector 0.3.7.

## 0.99.0 · 2026-12-21

- **A safer start on Windows.** Two ways a start could hang are closed. The engine no longer asks a Windows service (WMI) that may never answer, and nothing it loads or starts can wait on the pipe to its window, which stopped FormWav on one PC. Neither was reported for FormMorpheus.
- **`run mcp`.** `./formmorpheus run mcp` starts FormMorpheus's MCP server for Claude Code and other agents, from the source or the installed app, also while the window is closed; a tool that needs the window opens it. `run mcp --check` says whether it works.
- **FormMorpheus opens on Start:** a new movie, Open, your recent movies and the examples. Movies, in the panel at the left, is the wall of all your movies, and leaving a movie still takes you there.
- **Home's side panel stands beside the Theater.** Drag its edge to resize it, double-click the edge for the usual width, or hide it with the arrow button. It has Claude Code, Chat and Terminal, and Preferences at its foot.
- **The agent dock's tour shows once.** It opens with the dock the first time and not again, whether you finish it, skip it or close the dock. **Show agent dock tour again** in Preferences brings it back.
- **All 26 family themes** are in Preferences, Graphite, Dusk, Fjord, Aurora and Cocoa among them, with FormMorpheus's own 13 looks under More looks.
- **Settings stay.** The desktop window keeps its theme, panel sizes and other choices between starts.
- **Fewer password questions.** Preferences shows which keys are saved without opening the system's password store. A key is read only when something uses it.
- The gear is the last button of the title bar, and the arrow keys move through the sections of Preferences.

## 0.98.1 · 2026-12-21

Three reports from the tester.

- **Boil Start and Boil Stop are easy to find.** They were at the far end of the animation bar, past the edge of most windows. They are now under Line boil in the Style Palette, and always in view beside Done in the animation bar. The one that is lit is the key at the Playhead.
- **Remove from Stroke** in the Style Palette, beside Remove from Fill, takes a custom style off a line.
- **Select Styled is now Select Objects with This Style.** It selects everything in the drawing that uses the picked style, and says how many there are.
- **The Build Panel has a button in the title bar**, beside Layers and Properties. It opens and closes the panel in Dream, in Frames and while the Vector Studio is open. The button at the foot of the tools column shows in Dream too.
- "Build Panel in Frames" is gone; there is one **Build Panel** command for both.

## 0.98.0 · 2026-12-21

Line boil on the Timeline, from the tester's two requests.

- **Line boil plays in the open Vector Studio.** Press play with a drawing open and it boils there, as on the Stage. A change to the Style Palette shows at once, also while the movie plays.
- **Boil Start and Boil Stop** in the Vector Studio's animation bar set keys at the Playhead. A Start keeps the whole Style Palette as it is at that moment, every setting of every style, and the drawing boils with that look until the next key. Change the palette, press Boil Start further along, and the same drawing boils in a different way from there.
- **One channel.** All of it sits on one Line boil channel of the drawing: a filled square is a Start, a hollow one a Stop. Keys move, copy, paste and delete like any others, and a Start takes its look along. The Stage and the exports show it.
- formvector 0.3.6.

## 0.97.0 · 2026-12-21

- **Mesh lines** on the Warp and Distort cards, from the tester's idea to keep the white-line look as an effect. A grid in the colour you pick is drawn on the picture, only where it is drawn, before the bend, so the lines follow the Warp or Distort like contour lines. 16, 32 or 64 sets the number of cells across. The Stage, the preview and every export show it.

## 0.96.0 · 2026-12-21

Fixes for two more reports from the tester.

- **Warp and Distort from every Timeline view.** Add Effect, the right-click menus and the Build panel's Layer FX open their card and Stage handles in Channels, Graph and Schematic too. There the card opens on the Timeline's tab strip, since the Sequencer's Playhead pill is not shown.
- **No white lines.** A warped, distorted or posed picture draws in one piece; a strong squeeze left thin white lines along the mesh before.
- **Bone color.** The Bones card has a swatch for the skeleton's colour on the Stage, for drawings in the accent's colour. Accent goes back to the theme's. It is kept for the next session and is not part of the movie.

## 0.95.0 · 2026-12-21

Fixes for the five reports from the 0.94.0 testing round.

- **Clipping masks work as in Rive.** The bottom object clips the objects above it: they show only inside it, over its fill and under its stroke. Ctrl+7, the canvas menu, the shape bar's Clip and the Objects panel's clipping mask button all make the same clip now.
- **Release gives everything back.** The clipping object keeps its own fill and stroke, so after Alt+Ctrl+7 it shows again. Before, Ctrl+7 took its paint away and it stayed invisible after Release. A clip made in 0.94.0 or earlier keeps its old look.
- **Canvas Only leaves the drawing panels alone.** The Vector Studio's drawing panels stay open or closed as you left them when you switch to Canvas Only, Default or a saved workspace; their own button opens and closes them.
- **Close Movie closes the Vector Studio.** Ctrl+W with a drawing open, then a new movie, no longer brings back the old drawing's objects in an open Studio.
- **Hidden and locked layers.** A vector drawing on a layer hidden or locked in Layers & Properties does not open: Edit Drawing and Edit Objects are greyed out, and a double-click tells you to show or unlock the layer. Hiding or locking the layer of an open drawing closes the Studio.
- formvector 0.3.5.

## 0.94.0 · 2026-12-20

Fixes for every report from the 0.93.0 testing round, one Objects panel for vector drawings, the Style Palette, and a Canvas Only workspace.

- **Style Palette.** 0.90.0's dynamic palettes are back in the Vector Studio as their own panel: the drawing's brush, stamp and pattern styles as thumbnails, and every kind under New Style, where a click makes a style and gives it to the selection. A stamp style goes along a line, or covers a fill with stamps (**Apply to Fill**). Stamp styles have the settings of Moho's Stroke Brushes: Size variation and its scale, Spacing, Follow the line, Scatter, Angle jitter and drift, Hue and Brightness drift, Pressure sets opacity, Merge overlaps, One shape per stamp and Random order (try **Mixed shapes**), and **Line boil**, which moves the stamps every few frames as the movie plays. Editing a style repaints everything that uses it.

- **Properties and Stroke in the Vector Studio.** The drawing panels open on Properties, the same as FormPath's: the selection's position, size, rotation and shear, Fill and Stroke with the weight, Appearance and Quick Actions. Stroke follows Swatch Libraries, with weight, caps, corners, dashes, arrowheads and width profiles. Before, a stroke's weight could not be changed in the Studio.
- **The drawing panels' icon column.** Each panel has an icon on a thin column beside the panels. With the panels open, an icon scrolls its panel to the top; with them hidden, it opens the panel beside the column, and a click outside, Escape or the icon again closes it. The panels are a little wider, so the X, Y, W and H fields show a 3840-pixel movie's values whole.
- **Form Patterns are back** under Swatch Libraries, Patterns: 0.90.0's Checker, Stripes, Dots and Noise as pattern swatches.
- **Done in the light themes** shows light text on its dark button.
- **Menus over floating panels.** A menu or flyout opened from a floating panel, or from a panel opened from the icon column, shows above it.
- **One Objects panel.** A vector drawing's layers, groups, masks, locks and order are in the Vector Studio's Objects panel, FormPath's, the one that groups, locks what is inside a group and drags better. Layers and Properties' Objects tab no longer lists them: with a vector drawing picked it shows **Edit Objects in the Vector Studio**, which opens the drawing at that panel, and so does a double-click on the drawing's row.
- **Masks in the Studio.** Ctrl+7 makes a clipping mask of the selection (the top object clips the rest) and Alt+Ctrl+7 releases it; Ctrl+G and Shift+Ctrl+G group and ungroup, Ctrl+8 makes a compound path and Ctrl+] and Ctrl+[ arrange. Right-clicking the Studio's canvas opens the same object menu as the Objects panel. The Objects panel's clipping mask button works on a sublayer too.
- **One double-click** opens a vector drawing in the Studio, also when it sits inside a group; before, it took two or more.
- **Canvas Only.** Window, **Workspace**, **Canvas Only** (or Tab on the Stage) gives the Stage the whole window: the Timeline, the Build panel and the right column go away, the tools stay, and in the Studio its panels sit on the thin icon column as popups. Tab again brings back what was there. **Save Workspace...** keeps a layout of your own under a name, and **Default** brings back the usual one.
- **Every string in your language.** The Home sidebar, the level meter, an effect's switch, the colour disc, gradient stops, Go to Scene Start, the Perform hint, the layer kinds, Preferences' longer notes, the keys and keyring notes and Comfy's messages are translated in all 27 languages, and starter scene names follow the language. After changing the language, the Build panel's tiles, the Frames easing buttons and values, the terminal panel and the screen reader's summary change with it instead of keeping the old one.
- Panel labels stay on one line in every language (Brush Strokes in German and Russian wrapped).
- formvector 0.3.4.

## 0.93.0 · 2026-12-19

The Vector Studio is now built from the same UI pieces as FormPath's, from formvector 0.3.0, so the two apps' vector tools, panels and dialogs are one set, developed once.

### Changed

- The tool rail, option bar, panels, dialogs and Color Picker come from formvector's shared kit. They look and work as before. The Objects panel gains FormPath's right-click menu: Undo and Redo, Cut, Copy and Paste, Group, Transform, Arrange, Select, clipping masks, compound paths and more.
- Escape no longer closes the Studio. It cancels what the tool is doing, then leaves an isolated group, then clears the selection. Done or Enter closes the Studio; Escape never closes the floating tool panel, and with a tool flyout or menu open it closes only that.
- The tool rail now takes the place of the Frames and Dream tools column, in the same spot and at the same width, lined up with the Timeline 8 px from the edge. Opening a drawing moves nothing: not the Stage, and not the Build panel when it is open. The Frames and Dream tools column is a little wider to match.
- Point keys survive edits that add, remove or resample points: Add and Delete Anchor Point, the erasers, splitting, welding, Smooth Lines and the rest. Every key keeps the drawing's shape there, and the pieces of a split stroke keep animating.
- With Animate Points on, the Width tool keys a line's width: a width point added at one frame grows from the frames before.
- Copied brush stroke keys paste onto any brush stroke in the Points channel, its samples matched along the line; path keys still need a path with as many points.
- The tools' dialogs (Rotate, Scale, Shear and the others) show their whole values and units again.

### Languages

- Nothing in the Studio is left in English in any of the interface languages: the library's own messages, default names and Undo and Redo step names, swatch kinds in tooltips and the paste message are translated.
- A new Vector Drawing, any other new block and a new movie from the library are named in the window's language. Names you type, and names already saved, stay as they are.
- In Danish, Norwegian, Dutch and Swedish (and German), the Studio's Release buttons (Perspective Grid and the others) use the drawing term, no longer the audio compressor's Release.
- In right-to-left languages the Studio's bars and drawing panels mirror with the rest of the window, and its tool flyouts open beside the rail inside the window.
- Shortcuts are written the way your keyboard and language name them: Strg and Umschalt in German, Maj in French, the ⌘ ⌥ ⇧ symbols on a Mac, in tooltips, menus, Home, Help and the shortcuts list.
- A dimmed tool's hint, the canvas readouts (W, H, D) and the Layers panel's rows are in your language.
- The New Movie dialog's size fields and the Frames Pen hint are in your language.

### Fixed

- Labels fit in every language: the Properties, Objects and Library tabs stay on one line, the Bones card's buttons and the Theater button no longer break, Build tabs show their whole name, and Movie Settings shows a long frame-rate choice whole.
- The Studio's drawings bar keeps the panels switch and Done in view on a small window or in a long language; the other controls scroll between arrows that show where there is more.

### Building

- formvector 0.3.2 is pinned by hash.
- The window check stops with a clear message when it is run with a Python that cannot serve WebSockets, and the engine tests install the pinned test packages on every run.

## 0.92.0 · 2026-12-19

The Vector studio now runs on formvector, the vector library FormMorpheus shares with FormPath, as a tester asked: the same tools, names, icons, shortcuts and settings in both apps, and tools that are clear about what they work on.

### Changed

- The Vector studio's tool rail, option bar and panels are FormPath's, in FormPath's groups, with their icons, names, shortcuts and settings. Every FormPath vector tool is there; so are FormMorpheus's own: the Vector Brush, the Magnet, Fill with gap closing, Close Gap, the Stroke Eraser's modes, Direct Selection's Falloff and the Brush Strokes panel (smooth, thicker, thinner, weld, split, convert either way).
- A tool that cannot work on what is picked, or on the layer you are on, is dimmed and says why when you point at it. Where a conversion helps (Convert to Path, Convert to Stroke) it is one click away in the option bar.
- The Magnet moves only the points that are there and adds none, with the same falloff, strongest at the centre and nothing at the edge.
- Palettes are Linked Palettes on swatches, with the same custom styles (brush profiles, stamps, tiles, gradients). A palette color can still be keyed on the Palette lane.
- Drawings, holds, New and Copy Drawing, Reverse, In-between, the onion skin, Light Table, Animate Points and point keys work as before. A Magnet pull or a Direct Selection drag on an animated path keys it at the Playhead, as before, and now on a brush stroke too: with Animate Points on, a stroke you pull at one frame moves there smoothly from the frames before, and its keys show in the Points channel.
- Text in a Vector drawing set in one of the bundled fonts (Permanent Marker, say) shows in that font when the movie is opened again and in exports, not in the fallback face.
- Each edit in the studio is still one undo step in the movie.
- The tool rail is one column by default; the chevron at its top switches it to FormPath's two-column toolbar and back, and the choice is kept. Each tool family stays on its own rows. When the tools are taller than the space, the rail scrolls, and the same "more below" hint the menus use shows while more tools are below. Fill and Stroke at its foot are never cut off, and the rail sits right against the window's edge, with no empty strip beside it.
- The tool rail floats: drag its grip off the edge, right-click its top or choose Window > Float Tools, and it becomes a panel you can place anywhere in the window. Drag it back to the Stage's left edge, double-click its title, press its pin or choose Window > Dock Tools to put it back where it was. Its place, columns and floating state are kept.

### Files

- Movies are saved in project format 2, which keeps Vector drawings as the library's nodes. A movie saved by 0.91.0 or earlier opens as it always did and is converted as it opens: strokes, fills, paths, shapes, gradients, palettes, custom styles, object layers and groups, clipping layers, point keys, holds and every drawing come across. Saving writes the new format, which FormMorpheus 0.91.0 and earlier cannot open (they say the movie was saved by a newer FormMorpheus).
- Board sketches are kept the same way; shapes drawn on a sketch are no longer dropped when the movie is opened again.

### Building

- formvector is fetched by hash from formai-binaries when the app is built and compiled into it, so every copy has it from its first launch, offline too. A daily workflow proposes each newer formvector release as a pull request after checking its archive and building and testing FormMorpheus with it.

## 0.91.0 · 2026-12-19

Two requests from users for the Vector studio.

### Added

- **Magnet** (T) in the Vector studio's tools. A circle follows the pointer; press and drag, and every path point (with its handles) and brush-line point inside it comes along, fully at the centre, less towards the edge and not at all at the circle. A faint inner ring marks half strength. The points and how much each one moves are set when you press, so nothing joins or drops out mid-drag. It reaches every path, shape and brush line of the drawing on object layers that are shown and unlocked.
- A Magnet pull bends lines smoothly even where they have few points: points are added on the line inside the circle when you press, without changing how it looks, and an undo takes them away again.
- The Magnet's **Radius** is in the bar, in movie pixels. On the Stage, **[** and **]** shrink and grow it and an **Alt**-drag left or right resizes it. It is kept for next time.
- One Magnet drag is one undo step. With Animate Points on, it keys the paths it moves at the Playhead, as Direct Selection does.

### Changed

- **Direct Selection** (D) grabs the lines between the points, as in FormPath. Over a segment it lights up and the cursor shows a curve. A click picks the segment's two points (Shift adds or removes them). Dragging a straight segment moves it; dragging a curved one bends it so it passes through the pointer, with its two points staying put. Points and handles still win where they overlap a line. Before, a click on a line picked the whole path and the drag moved all of it: use Select Strokes, or box all the points, for that now.
- Direct Selection, Add Point and Scissors leave paths on hidden or locked object layers alone, as Select Strokes and the eraser do.

## 0.90.1 · 2026-12-18

From the tester's notes passed on by Morpheus on the FormAI Discord.

### Fixed

- Dream shows the Stage again. Since 0.88.0 added the tools column, the Stage could end up under the Layers panel and the Build panel stretched across the middle; the tools column, the Build panel, the Stage and the right column now sit side by side.
- The Build panel and the right column no longer push each other or the Stage away when you drag their edges: each stops where the Stage would get narrower than 320 px. A Build panel width saved by the broken layout is not used again.
- Picking strokes, fills or paths in Objects and pressing Group or Group Picked no longer makes them vanish and leaves an empty group. A movie saved since then opens with them back, inside the group.
- With the FormMorpheus engine not running, New Movie no longer freezes the window.

### Changed

- The **Layers and Properties** button in the title bar, beside Board, now works in Frames too. Dream and Frames each remember whether the right column is shown. The fold arrows on Layers and Properties stay.
- The Movie FX and Layer FX switch in the Build panel's Effects tab is smaller.
- The Objects bar keeps **+ Layer** and **Delete**. Group and Group Picked are gone (Group from the Vector studio's Objects panel too): make a layer and drag what you picked onto it. Group Object Layers is still on a layer row's right-click menu.

## 0.90.0 · 2026-12-18

From the tester's notes passed on by Morpheus on the FormAI Discord, and the loose ends 0.89.0 left open.

### Added
- Warp, Distort and Bones are now effects. They moved out of Move & Scale into a Deform group, first in every Add Effect list (the Sequencer, Channels, Schematic and the Action menu's Filter view). Every Add Effect list now uses the same groups: Deform, Color, Blur and Sharpen, Light and Shadow, Stylize and Keying. Movies made before open unchanged.
- The Build panel's Effects tab has two large buttons at its top: Movie FX, the whole-movie effects as before, and Layer FX, a card with a picture for every layer effect. Pick a layer or block and tap a card to add the effect at the Playhead, with no right-click, so it works on a tablet. An added card can be opened or removed.
- Refresh From Drawing on a drawing stamp copies the shapes again from the drawing it was taken from, as that drawing is now.

### Fixed
- Warp and Distort on the Main Stage now sit on the drawing's own box, as they do in Raster Drawing and Flipbook Edit, instead of the whole canvas. A drawing that changes size from frame to frame gets one box over every frame, so a bend keeps its place. Warps and Distorts keyed in earlier versions look the same.
- Show Weights on Bones covers only the drawing, following its shape frame by frame, instead of the whole canvas, and the tint is smooth. Posed drawings bend as before, and frames with bones draw faster.
- A new gradient's handles no longer hide under the transform box's handles.
- The Palette lane's channel names (Style 3 red) and the Graph's channel tooltips show in the interface language.

### Changed
- The Vector Brush's steadying uses the same code as the Board's pen; strokes come out the same.
- The manual and the wiki describe the 0.89.0 features: palette styles, style kinds, gradient points, the docked drawing panels, the colour picker, Board smoothing and shapes, Duplicate Panel, timeline folders and point keys picked together.

## 0.89.0 · 2026-12-18

Issue #103 from the FormAI Discord, Bug 2.2 from the bug-report channel, and the tester's notes on the Vector studio and colours.

### Added
- Palette styles for vector drawings. Each drawing has numbered swatches in a Palette panel: pick one before you paint, and editing a swatch later recolours every stroke and fill that uses it, across every drawing of the block, in one step. A swatch's colour can be keyed over time.
- Custom fills, strokes and styles: linear and radial gradients, checker, stripe, dot and noise patterns, tapered, rough, dashed, zigzag, wavy and calligraphic brush strokes, and stamps (dots, stars, sparkles, hearts, leaves, diamonds, flowers, drops, or any vector drawing) repeated along a line. They work on brush strokes, pen and line paths, fills and shapes, and look the same in SVG, PNG and video exports.
- Gradient points you can edit: a stop bar to add, move, recolour and remove stops, and handles on the Stage for a linear gradient's ends and a radial gradient's centre, radius and focus.
- The Vector studio is a full workspace: Palette, Style, Stroke, Shapes, Arrange, Drawings, Onion Skin, In-betweens and Objects panels dock beside the Stage, and nothing hides behind a More menu any more.
- A colour picker in the app, from FormVis: a colour wheel, a field and strip in HSB, RGB or Lab, sliders, hex, alpha, an eyedropper, recent colours and saved swatches. Every colour field uses it, so Linux no longer opens GNOME's Select Color dialog.
- The Board's pen has smoothing, the Board has line, rectangle, ellipse, polygon and star tools, and Duplicate Panel (Ctrl or Cmd+D, the panel's right-click menu or the Movie menu) copies the picked panels.
- Folders show in the timeline: a tinted folder row with a fold in Channels and the Sequencer, its layers with the folder's colour band, and a Folder Color menu.

### Fixed
- Animated point keys on the Frames timeline can be picked together with a lasso, Shift or Ctrl, moved, Alt-stretched, eased, copied and deleted, on the Stage and in Edit Drawing (Bug 2.2).
- Pasting or duplicating a vector block kept only its drawings, losing its object layers and base layer switches.
- Scrolling the Sequencer no longer rewrites the track header icons on every frame.

## 0.88.1 · 2026-12-17

From the FormAI Discord bug-report channel (Batch 2, Bug 2.1).

### Fixed
- Ripple keys showed in the Sequencer but not in Channels or Properties. A channel you hide in Channels stays hidden on every layer and in every movie, and adding that effect again did not bring it back. Adding an effect, or any other lane, now shows its channel again.
- Hide Channel now tells you which channel it hid and that Show All Channels, on the right-click menu of any channel, brings it back.

## 0.88.0 · 2026-12-17

The second round from the FormAI Discord bug-report channel: the Objects panel, and panels you can work with a pen or a finger.

### Fixed
- Group and Group Picked in the Objects panel made empty groups. They now take whatever you picked: object layers and groups, the base layer, and strokes, fills and paths (Ctrl or Shift picks more). Strokes, fills and paths go onto a new layer inside the group, and so do the base layer's. New Object Group makes an empty group only when nothing is picked.
- Group Picked now works for the base layer, for strokes and for paths, and the layers no longer have to sit side by side.
- The base layer has its Eye and Lock, which the Stage, the editor and SVG export obey. Its Mask shows but stays off, because nothing is under the base layer to clip to.
- The repeated "1-10 Frames" row at the top of Objects is gone: the drawing's name moves into the header.
- The Layer, Group, Group Picked and Delete buttons stay in view while you scroll Objects.

### Added
- Drag and drop in Objects, with a mouse, a pen or a finger: drop a layer or group into a group, or above or below another one; drop strokes, fills and paths onto any layer, onto the base layer, or into a group. Dragging something picked carries everything picked.
- Each object layer and group folds and unfolds.
- Double-click a layer or group in Objects to pick everything in it on the Stage. Double-click a layer of the frame grid to pick all its blocks.
- A Delete button in Objects removes the picked layers and groups, or the picked strokes, fills and paths.
- The vertical tools column now shows in Dream as well as Frames, and the Board's drawing layout has a vertical pen, eraser and camera strip.
- In Frames, Layers and Properties each fold to their header with the arrow at their top.
- The right column in Frames and the Build panel widen and narrow from their inner edge. Double-click the edge to reset.
- Scrollbars you can drag, for pens and fingers, on the Timeline (across and down), the frame grid, Layers and Properties.
- A pen slide on the Timeline's ruler zooms time. A thin strip at the Timeline's right edge changes the track height when you drag it up or down; double-click it to reset.

## 0.87.1 · 2026-12-17

The fill bug from issue #99, and the Layers panel and Frames bugs from the FormAI Discord bug-report channel.

### Fixed
- Fill (K) inside shapes drawn with the Line tool cut long diagonals across the corners. The fill now reaches every corner. (#99)
- With Large gaps, clicking Fill in a narrow area, such as a thin strip between two lines, did nothing. Fill now finds the area.
- Ctrl-click and Shift-click in the Layers panel now select those layers' contents on the Stage too, so Group, Duplicate and the other commands act on all of them. Picked rows are easier to see, and right-clicking one keeps the others picked. On a Mac, Ctrl-click picks a layer instead of opening the menu.
- The Layers panel's right-click menu now has Group and Ungroup, the same as Ctrl+G and Shift+Ctrl+G, which make the Timeline's groups. Folders stay as they are.
- Duplicate Layer copies every picked layer. A layer inside an opened group gets Duplicate, and a folder's menu gets Duplicate Folder, which copies the folder with all its layers.
- On the main Stage in Frames, Add, Subtract, Clip, Merge, Blend and Weld were always greyed out. With a Vector drawing picked, they now act on all of its shapes, and Split opens Edit Points so you can press the point to split at.
- In Keyframe and Perform, several objects picked with Shift showed no outline. They now show the same outline as in Compose, without the scale and turn handles.
- Choosing the Brush or the Pen and pressing Done without drawing left an empty Vector Drawing layer, with a box the size of the canvas that blocked picking anything under it. Done now removes that drawing and its layer. A Vector drawing with nothing drawn never covers the Stage.

## 0.87.0 · 2026-12-15

Fixes from a full pass over the Linux build: the installed package was started and every command, control and desktop feature was used.

### Fixed
- In Keyframe and Perform, a value typed in Properties on a block without keys moved the whole block, so a second value at another frame did not animate. It now sets the first key at the Playhead, as a drag on the Stage does.
- Add Panel, Import Pictures, Drawing Layout and Play Animatic run from a menu or Search outside the Board seemed to do nothing. They now bring up the Board.
- Back to Board showed on the Board when the drawing layout was closed, and the camera direction list showed with every tool. Each now shows only when it applies.
- A list hidden in code kept showing its dropdown, for example the Color panel's harmony list outside Harmony. Dropdowns now hide with their list.
- Ctrl+K did nothing in Draw & Paint, and the letters typed next ran paint shortcuts. Search now opens there too.
- Search found nothing when a command was typed with the dots its menu shows ("Open..."). It now finds it.

## 0.86.0 · 2026-12-15

Skew in drawings, from the FormAI Discord bug-report channel (Bug 4). Free scaling and skew on the Stage's box for Groups, Drawings and Objects came in 0.79.0; this adds skew inside drawings and fixes how a keyed skew follows the pointer.

### Added
- In a Vector drawing, Ctrl (Cmd on a Mac) on an edge handle of the Select Strokes box skews the picked lines, a group or an object layer about the opposite edge; Shift steps by 15 degrees. A corner still scales each way on its own.
- The cursor over a Select Strokes box handle shows what a drag there does, and turns on the edge handles while Ctrl or Cmd is held.
- What's New has the 0.86.0 addition.

### Fixed
- On the Stage in Keyframe and Perform, a skew with the anchor off the middle of the box moved the dragged side less or more than the pointer. The side now stays under the pointer.
- Select Strokes looked like Select on the main toolbar and like Direct Selection in the Vector studio. It now has its own icon, a pointer on a selected line with its end handles, in both.

### Languages
- What's New for 0.86.0 is in all 27 languages.

## 0.85.0 · 2026-12-16

A fuller Board (#87).

### Added
- Drawing Layout: double-click a panel to draw on it large, over the whole board, with a pen, an eraser and camera directions. Back to Board or Escape returns.
- Pictures on the Board: Import Picture puts a picture under a panel's sketch, Import Pictures makes a panel of each picture, and pictures dropped on the board do the same.
- Sounds on the Board: Attach Sound gives a panel a sound or music file, with where it starts in the file and its volume; Board Sound plays one file under the whole board.
- Camera directions on a panel: Pan, Zoom In, Zoom Out, Truck, Shake and Frame, drawn as labelled arrows, a zigzag or a dashed box. They show on the board, in the animatic and on the contact sheet, never in the scenes.
- A board timeline under the panels: drag a clip to reorder, drag its edge to change the length, and set a cut, dissolve or wipe into each panel.
- Play Animatic: the board plays over itself with its pictures, directions, dissolves, wipes and sounds, and each panel's note and dialogue.
- Use as Reference: the picked panel shows faintly under the Stage while you draw, in its scene once it is linked. It is never exported.
- What's New has the 0.85.0 additions.

### Changed
- Make Scenes links each panel to its scene and, run again, updates those scenes instead of replacing every scene in the movie; scenes it did not make are kept. It also writes Board Pictures, Board Sounds and Board Music tracks, and the panels' dissolves and wipes.

### Languages
- Everything new on the Board and What's New for 0.85.0 are in all 27 languages. The longer command descriptions in the command palette are in English for now.

## 0.84.0 · 2026-12-16

Effects in the Properties panel, Add Effect in the Sequencer and Channels, and value drags, as reported on the FormAI Discord bug-report channel.

### Added
- Add Effect on the right-click menu of a block in the Sequencer and of a layer or a channel in Channels. It lists every effect, as Schematic does, and adds it to the picked block.
- Pick an effect's key in Channels or the Sequencer, or click the effect's channel name, and Properties shows that effect's settings at the Playhead.
- A key button after every value in Properties: filled where the value has a key at the Playhead; click it to add or remove that key.
- Drag a number's label in Properties left or right to change it; Shift takes bigger steps, and one Undo takes the whole drag back.
- What's New has the 0.84.0 additions.

### Fixed
- Properties could be edited in Schematic, where keys do not show. It is now read-only there, with a note saying where to change values.

### Languages
- Effects in Properties, the key buttons, the value drags and What's New for 0.84.0 are in all 27 languages.

## 0.83.0 · 2026-12-15

Object layers, groups and clipping masks in Vector drawings, as reported on the FormAI Discord bug-report channel.

### Added
- Object layers and object groups in a Vector drawing. Objects lists them under the picked drawing, top first, with every stroke, fill and path of the drawing at the Playhead under its layer. Everything drawn before is on the Base layer.
- What you draw, with any tool, goes on the object layer chosen in Objects. New Layer, New Group and Group Picked (Ctrl or Shift picks more) are at the top of Objects; right-click a layer for Rename, Hide, Lock, Move Up and Down, Move Out of Group, Ungroup, Move Picked Objects Here and Delete.
- Clipping Mask for an object layer or group: it shows only where the one directly below it draws. Nothing in the drawing is cut, so turning it off brings all of it back. SVG export keeps it as a mask.
- Click a stroke, fill or path in Objects to select it on the Stage.
- Select Strokes on the left toolbar in Frames: one click opens the drawing with Select Strokes.
- Clipping Mask in the Layers panel's right-click menu.
- What's New has the 0.83.0 additions.

### Fixed
- The Objects panel did not list the strokes, fills and paths of a Vector drawing, so they could not be picked from it.

### Languages
- The object layers, the Objects tree, Select Strokes and What's New for 0.83.0 are in all 27 languages. The longer command descriptions in the command palette are in English for now.

## 0.82.0 · 2026-12-15

Snap joins brush lines (#86).

### Fixed
- With Snap on, a vector brush line now joins what it starts or ends near: a nearby point or line end, or anywhere along another brush line or path. Before, Snap worked only for Pen, Curvature and the shapes, so a brush line drawn up to another one stopped short and left a gap.
- A brush line that comes back to where it began joins its own start, so Close and Fill see a sealed shape.

### Added
- Snap's reach beside the magnet: Low, Medium or High (6, 12 or 20 screen pixels), kept for next time and used by every tool that snaps. Medium is the default; before, the reach was 8.
- What's New has the 0.82.0 addition.

### Languages
- Snap's reach and What's New for 0.82.0 are in all 27 languages.

## 0.81.0 · 2026-12-15

FormMorpheus for Android, language model providers and the Assistant, OpenCode, Grok Build and Ollama in the terminal panel, and FormMorpheus's own titlebar on Windows and Linux.

### Added
- FormMorpheus for Android 14 and newer: the same window and engine as on a computer, the desktop layout on a wide window with a mouse and touch-sized controls on tablets and phones. Movies, pictures, video and sound open from other apps through Open with and Share, and exports go out through Android's save sheet or Send.
- On Android the terminal panel has the Assistant, Termux agents (Claude Code, Codex, OpenCode or Grok Build installed in Termux, started there, or the two steps that let FormMorpheus start them) and Ollama, reached by its address on your network or in Termux.
- Preferences · Providers: choose the language model for the Assistant from OpenCode, OpenCode Go, Anthropic, OpenAI, xAI, Google, OpenRouter, Ollama, LM Studio or your own OpenAI-compatible provider, with its address, model and key. List Models fills the model list from the provider.
- The Assistant (Window · Assistant): ask in words and it runs FormMorpheus's own menu commands, one at a time, in the open window, where you see each change and can undo it. It is off until you turn it on in Preferences · Providers.
- OpenCode and Ollama in the terminal panel, its More agents menu and Install Agent Program. OpenCode's tab works on the open movie through FormMorpheus's tools, as the other agents do; Ollama runs the model chosen for it.
- A Window menu with the Graph Editor, the Media Bin, Characters, the Build panel and the terminal panel.
- `./formmorpheus agents install` also sets up OpenCode.
- What's New has the 0.81.0 additions.

### Changed
- On Windows and Linux FormMorpheus draws its own titlebar from the moment the window opens: the app icon, the menus, the movie's name, minimise, maximise or restore and close, with resize edges on Linux. On Linux, View · Use the Desktop's Titlebar keeps your desktop's instead, with the menus in a row under it.
- On macOS the menus are only in the menu bar at the top of the screen. Menus in Window and Custom Title Bar are gone.
- Grok is called Grok Build everywhere. Cursor and Antigravity are also found by their other program names.
- Keys (the Comfy sign-in key, the voice keys and the providers' keys) are kept in your computer's keychain, or, where there is none, in an encrypted file only you can read, with its key kept apart from it. Keys kept before move over by themselves. A key file that will not open is reported instead of being treated as empty.
- The installed app answers MCP over standard input and output with its engine program and `mcp`, and opens FormMorpheus when it is not running.

### Languages
- The providers, the Assistant, the Window menu, the titlebar setting, the new agent programs and Termux agents are in all 27 languages.
- The Termux agents and Ollama tabs, their setup steps and messages, the providers' note and What's New for 0.81.0 are translated too.

## 0.80.0 · 2026-12-15

Picking keys as in any list, and stretching them in time.

### Added
- In Channels and the Sequencer, Shift-click picks every key from the last key clicked to this one, across the rows, lanes and tracks between.
- Alt-drag the first or last picked key to spread or squeeze the pick in time about the other end. Keys keep their values and easing, land on whole frames, and stop before two would meet or one would leave its block; a readout shows the span and the percent, Channels draws a bracket over the frames, and one Undo puts them back.
- What's New lists the 0.78.0 to 0.80.0 additions, each with Show Me.
- The keyboard shortcuts in the manual list the key picks, the stretch, and the Stage's Shift and Ctrl handles.

### Changed
- In Channels, Ctrl-click (Cmd-click on a Mac) adds or drops one key, and Shift-click picks a range; before, Shift added and removed and a Ctrl press on a key replaced the pick. A Ctrl or Cmd lasso now flips each key it takes in or out of the pick.

### For agents
- New MCP tool `retime_keys`: it asks first, then stretches or squeezes one content's keys (one lane or a range of frames) to a percent or a number of frames, holding the first or last key, and saves the movie. `get_movie` lists each content's key frames per lane.
- The skill pack gains a key-editing sub-skill; mcp-tools covers `retime_keys`.

## 0.79.0 · 2026-12-15

Squash, stretch and skew for every content, on the Stage, in Properties and for agents.

### Added
- Corner handles scale each way on their own, so a group, a drawing or any content can be squashed and stretched; Shift keeps the proportions, as in Animate and Illustrator.
- Side nodes stretch one way on every kind of content, groups and drawings included; Shift scales the whole content from that side, as the side nodes on a group used to.
- Skew: hold Ctrl (Cmd on a Mac) and drag a side node. Top and bottom slant the content sideways, left and right up and down, and Shift steps by 15 degrees. The box slants with the picture, the readout shows the skew, and Undo puts it back in one step.
- Skew X and Skew Y are Move channels (KX and KY in the Graph), keyed at the Playhead in Keyframe and Perform like the other channels, so a slant can be animated and eased. They show in the Graph once a content is skewed.
- Properties shows Scale X %, Scale Y %, Skew X and Skew Y beside the place, scale and turn.
- Parent to and Move out of group keep a slanted look, and Mirror an action mirrors its skew.

### For agents
- New MCP tool `transform_content`: it asks first, then sets one content's place, Scale X and Y, Skew X and Y and turn, as Move keys at a frame or as its unkeyed place, and saves the movie. `get_movie` now lists each content's id, its current place, scale, stretch and skew, and whether it has Move keys, so an agent can name a content exactly.
- The skill pack's stage-editing sub-skill covers transforms (the handles, the order scale, skew, turn, and where each piece lives), and mcp-tools covers `transform_content`.
- Every new word is in the 27 languages.

## 0.78.0 · 2026-12-15

Boxes that hug what is drawn and follow their groups, and the Build panel in Frames.

### Fixed
- A drawing made with the Vector Brush, Pen, Curvature or the vector editor's own shape tools had a box the size of the whole movie frame, so a click anywhere picked it and what lay under it could not be reached. Its box now hugs its lines, fills and paths, at the top level and inside groups, and it is picked only where it draws. A blank vector drawing keeps the frame-sized box so it can still be found.
- A part picked inside an animated group kept its box where the part was when the group stood still: the box, handles, pivot and motion path now move, turn and scale with the group at every frame, and dragging the part follows the pointer under a turned or scaled group.
- With the Build panel open in Frames, the shape bar (Add, Subtract, Clip and the rest) covered the panel's tabs. It now sits over the Stage.

### Added
- While a vector drawing is open in Frames, the Build panel's toggle leads the vector control bar, since the tools column that holds it gives way to the vector tools.

### For agents
- The skill pack gains a stage-editing sub-skill (boxes and picking), and its description is back under the 1024 characters the skill surfaces accept.

## 0.77.0 · 2026-12-15

Groups open in every Timeline mode, and the Graph pans, zooms and switches channels as it should.

### Fixed
- In the Sequencer, a group opened only in Compose. In Keyframe and Perform its arrow did nothing and a group opened elsewhere showed none of its layers. It now opens in every mode, with its own layers under its key lanes, and clicking a layer's block picks that part.
- The Graph could not be panned with a trackpad: every wheel zoomed and a sideways swipe did nothing. It now follows the Sequencer: swipe or wheel to pan, Ctrl or Cmd with the wheel (or a pinch) to zoom time, Alt with the wheel to zoom the values.
- Space held over the Graph started playback. It now turns a drag into a pan, as on the Sequencer.
- The zoom buttons at the foot of the Graph (− ↔ + and − ↕ +) changed only the hidden Sequencer, so they seemed dead. They now zoom and fit the Graph's time and values, with tooltips that say so; Ctrl+=, Ctrl+- and Ctrl+0 zoom the Graph too while it is open.
- Switching the Graph to Scale X, Scale Y or Opacity took about half a second and piled up the value labels. It is now as quick as the other channels, with one label every few steps.
- Zoomed far in, the Graph's frame ruler repeated numbers (0 0 1 1). It now labels whole frames only.

### Languages
- The Graph's six zoom tooltips are in all 27 languages.

## 0.76.0 · 2026-12-14

Picks that bring the Playhead along, Split at Playhead for parts in groups, and Vector Drawing as a full workspace.

### Added
- Vector Drawing opens as a workspace: the tools sit in a column at the far left of the window and the control bar runs the full width above the column and the Stage. The column can be dragged off to float anywhere and docked again by dropping it at the left edge, double-clicking its grip or pressing its dock arrow.
- Preferences · Timeline · Vector tools picks the layout: two columns with every tool (the default), one column with grouped tools (right-click or hold a slot for its others), or the earlier bar across the top.
- Preferences · Timeline · One Direct Selection tool for path points and drawn-line points makes A edit both.
- Fill and Stroke swatches under the tools, with Swap (Shift+X). Fill colors fills and closed shapes; Stroke colors lines.
- Shape tools: Rectangle (S) with rounded corners, Ellipse (O), Polygon, Star and Line (\), each an editable path, with a preview while you drag.
- Eyedropper (I) takes the colors and stroke style of a line, fill or path.
- A Stroke section: line ends, corners, dashes, where the line sits on a closed shape's edge, and linear or radial gradient fills. They show on the Stage and in SVG export.
- An Arrange section: align, distribute, turn 90 degrees, Round Corners, Grow, Shrink and Reverse Path.
- Snap (the magnet, or ;) to path points, line ends, and the frame's corners, edge middles and centre.
- The control bar starts with the icon and name of the tool in use. Sections that do not fit move into More, so the bar stays one row.
- Split at Playhead, Hide Part, Move out of group and Delete Part on the Channels and Layers menus when a part inside a group is picked. Ctrl+B splits a part at any depth.
- Preferences · Timeline · When you pick from a list, the Playhead: moves to it when it is not on the Stage (the default), always moves to its middle, or stays where it is.

### Changed
- The zoom pill reads Full Screen, zoom out, the percentage, zoom in, Fit Stage, and Full Screen has its own icon so it is not taken for Fit.
- The Frames bar stays one row at every width. It scrolls sideways with an arrow and a fade where there is more, and its buttons turn to icons on a narrow window.
- "Split Content" on block menus is now "Split at Playhead", as in the Edit menu.

### Fixed
- Picking a layer, group or part in the Layers panel, Objects, Channels or the Sequencer left the Playhead where it was, so the Stage could show nothing of the pick. The Playhead now comes to the middle of its block.
- Objects measured a part's frames in a nested group from the wrong place.
- After a group was trimmed at its start, Channels drew its parts, and Properties keyed them, as many frames late as the trim. They now sit where the Stage shows them.
- Split at Playhead was missing for parts inside groups and for blocks in the Channels view.
- After picking a part, clicking its group in Channels did not pick the group again, and the group's row could drop out of Channels.

### Languages
- Every new word is in all 27 languages.

## 0.75.0 · 2026-12-14

The Timeline's top row and the vector bar.

### Changed
- The Dream Timeline's top row no longer drops controls on a narrow window. It stays one row and simplifies instead: Theater and the Channels, Sequencer, Graph and Schematic tabs turn to icons, the level meter to its bars, and the frame readout to the frame number. The meter, readout, Preview and step buttons are there at every width.
- The groups in that row share the free room evenly with a set gap, so none touches the next and no long empty stretch is left.
- Theater has its own icon when narrow, so it is not taken for the step-back arrow beside Play.
- The vector bar is two rows at most. The first holds the tools; the second shows one set of controls at a time behind a switch: Tool, Shapes, Drawings or In-between.
- The tool row can float: drag it off by its grip, put it anywhere on the Stage, and drag its corner to resize it. Click the grip to dock it again. Its place and width are remembered.

### Fixed
- The level meter's numbers could be cut off when the meter was narrow. They now show whole or not at all.

### Languages
- The new words (Tool, Shapes, Drawings, and the float and dock labels) are in all 27 languages.

## 0.74.0 · 2026-12-14

Things kept inside their own areas.

### Fixed
- On a smaller window the Dream Timeline's top row ran together: the level meter and frame readout slid over Play and the step buttons. The row now gives way as it narrows: first the meter goes, then the frame readout and Preview, then Theater shows its icon only.
- The movie's title in the window bar could sit on top of the Dream, Frames and Board switch. It now keeps to the free space beside it and shortens with an ellipsis.
- While drawing on a vector layer, the Stage's Undo and Redo buttons were covered by the drawing surface and could not be clicked.
- In Keyframe mode the Action pill on the playhead could sit under the Timeline's zoom buttons. It moves above them, and the picked block is scrolled back into view when the Timeline changes size.
- The vector drawing bar could only use half the Stage's width, so it folded into a tall block over the drawing. It now spreads across the Stage before it wraps.
- The timecode in the Stage's corner was hard to read where a wide picture reached under it. It has a soft ground now.

## 0.73.0 · 2026-12-13

Objects.

### Fixed
- Objects lumped together the blocks of every layer inside a group when the group's layer was picked, so blocks with similar names could not be told apart. It now lists the group's own layers under the group; pick one and Objects lists that layer's blocks, with the group's name before it and an arrow back up.
- Groups in Objects were always open. They have a fold arrow now, in step with the Layers panel and the Dream Timeline.
- Nothing in Objects showed which part inside a group was picked. The picked part is marked, and so is the group layer holding it.
- Objects had no way to hide a block or a group. Each block and each of a group's layers has an eye.

### Languages
- The words added in 0.71.0 and 0.73.0 are in all 27 languages.

## 0.72.0 · 2026-12-13

Layers and the Dream Timeline in step.

### Fixed
- Opening a group in the Layers panel did not open it on the Dream Timeline, and the other way round, so a layer picked inside it could stay hidden on the Timeline. A group is now open or closed in both at once.
- The Dream Timeline did not show the names of a group's own layers. With the track headers on, they now show under the group's track, one step in, named as in the Layers panel, with their eye and lock; the one holding the picked part is marked.
- After picking one of a group's own layers in the Layers panel, the group itself could not be picked again until another layer was picked first. One click on the group's layer now picks it.

## 0.71.0 · 2026-12-13

Timeline.

### Fixed
- On a narrow window, the right column (Layers, Properties, Objects, Library) opened over the Timeline too and hid the end of its bar, Remove Frame among it. It now opens over the Stage only.
- The double arrows in the Sequencer's zoom buttons did nothing. The sideways one now fits the whole movie, the up-and-down one puts the tracks back to their usual height.
- Alt with the wheel zoomed in time, the same as Ctrl. It now makes the tracks taller or shorter, in the Sequencer and in the Channels grid, keeping the row under the pointer in place.
- Picking something outside the part of the Timeline in view did not bring it into view, or only sometimes (a layer above the tracks in view never, one below only when it was picked with its block). Any pick now scrolls the tracks up or down to its row, and along the frames when its block lies outside the frames in view, in the Sequencer and in the Channels grid.

## 0.70.0 · 2026-12-13

Shape strokes.

### Fixed
- A shape's stroke set to Inside or Outside looked jagged along the outline, and a thin line of the fill could show at its edge. Both now have the same smooth edge as a Center stroke, on the Stage and in what you export.

## 0.69.0 · 2026-12-13

Vector speed and words.

### Faster
- Onion skins in the vector editor are drawn once and then copied on each redraw, until their drawing, color or the view changes. With several skins of many lines, drawing and dragging stay smooth.
- Brush lines are turned into shapes about four times faster the first time they are shown.

### Languages
- Every word added to the vector tools from 0.64.0 to 0.69.0 is now in all 27 languages, along with the Fill gaps choices and the Intersect and Exclude buttons, which had stayed in English.

## 0.68.0 · 2026-12-13

Vector in-betweens.

### New
- In-between: 1 to 5 drawings worked out between this drawing and the next, with Even, Ease Out of This, Ease Into Next or Ease Both spacing. Lines, fills and paths blend; anything without a partner fades.
- Falloff for Direct Selection: moving points pulls the points around them along, less the further away, shown as a dashed circle.

## 0.67.0 · 2026-12-13

Vector frame by frame.

### New
- Onion skin counts in the vector bar: Before and After (up to 5 each), in the movie's onion colors, fading with distance.
- Light Table: everything else on the Stage washed out while you draw.
- Hold Q to flip through the drawings before this one and back.
- Drawing hold buttons: one frame less or more for the drawing under the Playhead, with its frame count shown.
- Reverse: the drawings in the opposite order.

## 0.66.0 · 2026-12-13

Vector select and transform.

### New
- Lasso picking in Select Strokes (a Box or Lasso choice, or Alt-drag).
- A transform box around the pick: corner and edge handles scale it (Shift keeps the proportions), and a knob turns it (Shift turns in 15 degree steps). Line widths scale with it.
- Flip H and Flip V buttons; Smooth Lines takes out wobble; Thicker and Thinner change line width.
- Copy, Cut and Paste in place of picked items (Ctrl+C, Ctrl+X, Ctrl+V), in the same drawing or another. Ctrl+D duplicates with a small offset.
- Line Width tool (W): drag on a line to widen or narrow it at one place, fading along the line.

### Fixed
- The eraser's menu (0.65.0) showed with every tool. It now shows with the Eraser only.

## 0.65.0 · 2026-12-13

Vector erase and fill.

### New
- The Eraser cuts what it passes over. A line loses the stretch under it and keeps the rest as separate lines; a fill loses the area under it.
- The Eraser has modes: Cut Everything, Cut Lines, Cut Fills, Cut Picked, and Whole Lines (the old behavior).
- Close Gap (G): a line drawn across an opening joins the two nearest line ends with an invisible gap line, so Fill can close the area. Gap lines show dashed while editing and never on the Stage or in exports.
- Fill: Shift-drag a lasso to fill every closed area it reaches. Clicking an existing fill recolors it instead of laying a second fill over it.

### Fixed
- A straight freehand line with a taper drew as a hairline. A two-point line now has samples along it, for both the taper and the eraser.
- A quick mouse line no longer thins as much.

## 0.64.0 · 2026-12-13

The vector brush, first of the vector releases.

### New
- Brush presets: Ink, Brush, Pencil and Marker, each with its own response to pressure and tapers.
- A Taper slider: how far each end of a line narrows to a point.
- Steadying: Smooth (as before), Rope (the line moves only once the pen is a rope length away, then follows it) or Off.
- With a mouse, line width follows speed: a quick movement draws thinner, a slow one full width.
- Shift as you press draws a straight line of even width.
- Behind: new lines go under the lines already drawn.
- Auto Close: a line that ends near its start becomes a closed loop. Auto Fill fills a closed loop with the color, under the lines.
- The brush settings are kept for the next session.

### Changed
- A line's outline is a smooth curve through its samples, so quick strokes no longer show corners. This also smooths lines drawn before.
- A finished line keeps fewer samples: the straight, even stretches lose theirs, while swells of pressure are kept.

## 0.63.0 · 2026-12-13

The FX Schematic, and the new words of 0.59.0 to 0.63.0 in every language.

### New
- An FX view in the Schematic tab, next to Stage. Each block on the movie's own layers is a row: the block, then its effects in the order they apply, ending at one Output node.
- Right-click a block for Add Effect (every effect) and Remove All Effects.
- Each effect node has a switch that turns it off while keeping its settings and keys. Drag an effect along its row to change where it applies. Right-click it for Effect On, Apply Earlier, Apply Later and Remove Effect. Click it and press Delete to remove it.
- The Schematic remembers whether it was last on Stage or FX.
- The words of the Timeline fixes, the channel list, the layer, channel and key menus, folders and both Schematics are translated into all 27 languages. es-MX and fr-CA use their parents' words.

### Changed
- A new folder's name is in the app's language.

## 0.62.0 · 2026-12-13

The Stage Schematic, the second part of the Timeline folders request (#69), which it completes.

### New
- A Schematic tab in the Timeline (Alt+4), in Frames and in Dream. It shows the table, every block on the movie's own layers and the camera as nodes, linked by who follows whom. A block that follows nothing hangs from the table by a dashed link, and the camera is linked to the block it follows.
- Drag from a node's right dot onto another node to make that block follow it, or onto the Camera to have the camera follow it. Drag from a node's left dot onto another node to follow that one, or onto the Table to follow nothing. A block keeps where it shows at the Playhead when its link changes.
- Click a link to pick it and press Delete, or right-click it for Delete Link: the block goes back to the table, or the camera follows nothing.
- Each block's node has the eye and lock of its layer, as in the Layers panel, and the layer's color. Folders show as a box around their layers' nodes.
- Click a node to pick its block. Double-click it to rename it. Right-click it for Follow Nothing, Camera Follows This, Rename, Focus on Current and Fit to Window.
- Drag nodes to arrange them, and their places are saved with the movie; Reset Layout puts them back in place by their links. Drag the background to pan and use the wheel to zoom. The bar has Focus on Current, Fit to Window and Reset Layout.

## 0.61.0 · 2026-12-13

Layer folders, the first part of the Timeline folders request (#69).

### New
- Folders in the Layers panel: the folder button (or New Folder in a layer's Folder menu) puts the active layer and the layers picked with it in a new folder, where the top one of them was. A folder's layers sit together under it, one step in; its arrow folds them away.
- Drag a layer onto the middle of a folder, or between its layers, to put it in; drag it between layers outside to take it out, or use Take Out of Folder. Drag a folder to move it with all its layers. A new layer made between two layers of a folder joins it.
- A folder's eye, lock and Timeline box hide, lock or show in the Timeline all its layers at once; a dash shows when only some are.
- Opacity (100% to 10%) and Color Filter (red, orange, yellow, green, cyan, blue, magenta, gray) in a folder's right-click menu, laid over each of its layers on the Stage and in exports, shown as a swatch and a percent on its row.
- Color Filter is also an effect of its own, for any block.
- Rename Folder (or a double-click), Ungroup Folder, which keeps the layers, and Delete Folder and Its Layers.
- In the Channels Timeline a folder's layers show the folder's name before theirs.

## 0.60.0 · 2026-12-13

The Channels view shows only the layers you pick, as plain channel rows, and the Layers panel, layer, channel and key menus are made whole.

### Changed
- Channels is a list of channels, not a tree: each shown layer has one header row and one row per kind of key channel, holding the keys of all its blocks. A group's own layers no longer open under it; their names say which group they are in.
- Ctrl-click (Cmd-click) and Shift-click in the Layers panel add layers to the Timeline for now without ticking their box; a plain click clears those picks.
- A layer's Timeline items now sit in a Timeline submenu; Pin to Timeline is called Show in Timeline.
- Layers shown in the Timeline start with their channels open, also under All Layers in the Timeline.

### New
- Select All Keys on Layer and Paste Keys in a layer's right-click menu, in the Timeline and in the Layers panel.
- Show Only This Layer in Timeline clears every tick and pick but this layer's.
- Select Channel Keys, Easing, Copy Keys, Paste Keys and Save Action in a channel's right-click menu.
- Copy Keys, Paste Keys and Reverse Keys in the right-click menu of picked keys. Paste puts them at the Playhead on the picked block.
- Clicking a block on another shown layer keeps the layer you came from in the Timeline.

## 0.59.0 · 2026-12-13

Fixes from the Discord bug report for the Channels, Sequencer and Graph Timeline and the Layers panel.

### Fixed
- In Sequencer and Graph, the Previous Frame button no longer sits over the Keyframe mode button.
- The play button in Channels shows pause while playing and play when stopped.
- A lasso over key channels no longer moves the Playhead in Compose, Perform or Keyframe mode; a click without a drag still does.
- A lasso can start from any empty part of the Channels Timeline, including below the last row and stretches of a layer with no block.
- Remove Frame and the other frame buttons no longer hide behind the Layers panel: in a narrower window they keep their glyphs and drop their words, and the bar wraps before anything is cut off.
- The mode buttons keep their glyphs when a narrow window drops their names.

### New
- Each layer in the Layers panel starts with a Timeline box: tick several to show their channels in the Timeline together. Ctrl-click (Cmd-click) or Shift-click layer names to tick them.
- A Split button in the Channels bar, and Split Content in a block's right-click menu.
- Save Action in the right-click menu of picked keys, including keys picked with a lasso; right-click an empty spot while keys are picked to get it.
- A lasso over a block's own row picks all of that block's keys under it.

## 0.58.0 · 2026-12-12

Point animation: paths move point by point inside a drawing, with their keys on a Points row in the Timeline. The new words of 0.52.0 to 0.58.0 in every language.

### New
- Animate Points (Shift+K) in the Vector drawing's bar: changing a path at a frame past the drawing's first makes point keys, and the path's points and handles travel from key to key.
- Points rows in the Timeline, one per animated path: drag a key in time, Delete it, or right-click for Linear, Smooth or Hold easing.
- Onion skin shows an animated path's shape at the keys before and after the Playhead.
- Remove the point keys at the Playhead from the vector bar or with Remove Keyframe (Shift+F6) on a picked point key.
- Every string added from 0.52.0 to 0.58.0 is translated into all 27 languages.
- Drag a layer in the Layers panel into a group, or out of one; its blocks keep their timing.
- What's New lists the layers, channels, Studio, vector path and point animation work.

### Fixed
- Closing the Build panel in Frames no longer hides it in Dream.

### Changed
- The tour shows the Layers panel and describes blocks on layers, Channels and the Sequencer; Create offers a new Layer, and a drag in the Sequencer that would make a new row says New layer.

### Improved
- Add Point and Delete Point on an animated path change every key, so the animation keeps working.
- Drawing as SVG saves animated paths as they are at the Playhead.

## 0.57.0 · 2026-12-12

The rest of the path tools: draw paths freehand, smooth, join, cut and rub them out, turn brush work into paths, and combine paths.

### New
- Pencil (N), Smooth (M), Join (J), Scissors (C), Knife (Y) and Path Eraser (R) in the Vector drawing's bar.
- To Path turns the picked brush strokes and fills into editable paths.
- Add, Subtract, Intersect and Exclude work on closed paths; with a path among the picked items, the result stays a path.
- Fill stops at path lines as well as brush strokes.

### Fixed
- J and L no longer start the Timeline shuttle while the Vector drawing is open.

## 0.56.0 · 2026-12-12

Editable vector paths: points with handles, drawn and edited with the Pen, Curvature, Direct Selection and point tools.

### New
- Vector drawings hold paths as well as brush strokes: points with Bezier handles, open or closed, with a line and a fill, editable point by point.
- Pen (P), Curvature (U), Direct Selection (D), Add Point (=), Delete Point (-) and Convert Point (X) in the Vector drawing's bar.
- The Pen in the Frames tools column now opens a Vector drawing with the Pen, for paths you can edit later.
- Select Strokes picks and moves paths, the color sets a path's line, and Fill inside a closed path fills it. Paths go in Drawing as SVG and in onion skins.

### Improved
- The Vector drawing's bar wraps onto a second row on a small Stage instead of hiding Done.
- While drawing frame by frame, the frame grid's bar gives the easing buttons' room to the frame controls.

## 0.55.0 · 2026-12-12

Dream becomes the Studio: the same Layers panel and Timeline as Frames, laid out for building and staging the movie.

### New
- Dream: the Layers panel, Properties, Objects and the Library sit in a column at the right of the Stage, beside the Build panel at the left.
- Dream: the Timeline has the Channels, Sequencer and Graph tabs and opens on the Sequencer, where the blocks are edited as before; Channels shows the key channels of the active layer.
- The layers button in the title bar shows or hides Dream's right column. On a window narrower than 1100 pixels, and on the iPad, the column opens over the Stage from that button.

### Changed
- Dream and Frames each remember their own Timeline tab.
- The Dream Timeline of blocks is no longer a view of its own: it is the Sequencer tab of the Timeline, in Dream and in Frames.

## 0.54.0 · 2026-12-12

The Timeline gets its Sequencer and Graph back in Frames, drawings are worked one interval at a time, and the Build panel opens in Frames.

### New
- Frames: Channels, Sequencer and Graph tabs at the start of the Timeline's bar (Alt+1, Alt+2, Alt+3). The Sequencer shows every layer's blocks with sound, markers, scenes, transitions, the Camera lane and Perform; Graph opens the curves of the picked block.
- Frame by frame: while a drawing is open, the bar shows which drawing is under the Playhead, New Frame (Alt+F7), Duplicate Frame (Alt+F6), Delete Frame and the frame interval (ones, twos, threes or fours).
- The Build panel opens in Frames from the person button at the foot of the tools column.

### Fixed
- After working in Frames, the Dream Timeline could come back scrolled past every track, showing an empty ruler until it was scrolled. It now holds its scroll to what fits whenever it is shown.

## 0.53.0 · 2026-12-12

A clean Timeline: the frame grid shows the channels of the layer you are working on, and of the layers you pin, instead of every layer at once.

### New
- Frames: the frame grid follows the active layer. Pick a layer in the Layers panel or on the Stage and its blocks and key channels show, already open; pin other layers (the pin in the Layers panel, or Pin to Timeline on a layer's menu) to keep their channels beside it.
- All Layers in the Timeline (the layers button in the bar) shows every layer, as before.
- Hide Channel and Show All Channels on a channel's right-click menu take a kind of channel out of the Timeline, for every layer, while it keeps animating.

### Improved
- A layer's color shows as a stripe on its row in the Timeline, and a pinned layer has a dot after its name.
- The names column is headed Channels; showing, hiding and locking a layer happen in the Layers panel.

## 0.52.0 · 2026-12-12

A Layers panel of its own in Frames, and dragging from the Library that lands where you aim.

### New
- Frames: the Layers panel heads the right column. Each layer shows what it holds, its name and color, and buttons to pin it to the Timeline, show or hide it and lock it. Click a layer to make it active, drag it to change the order, open a group or character into its own layers, and drop Library rows on it.
- Layer Color, Pin to Timeline and New Frame-by-Frame Layer on a layer's right-click menu. A frame-by-frame layer starts with one Vector drawing from the Playhead to the end of the movie, open for drawing.
- Every Library row can be dragged: saved items, symbols, the movie's drawings, groups and characters (as a copy), and its pictures, video and sound (as a new block).

### Improved
- While a Library row is dragged over the frame grid, the layer and the frames it would take light up, with the length it will have.
- A block dragged from the frame grid toward the Library goes back where it was as soon as it leaves the grid, and the Library tab lights up to show it will be saved there.
- Narrow windows keep every frame grid button in reach: the readout, then the mode names and the easing buttons step aside first.
- New layers are called Layer 1, Layer 2 and so on.

### Fixed
- A new movie in Frames had no layer, so Insert Keyframe, Insert Frame, the Brush and every drop did nothing until a layer was added. It now starts with Layer 1.
- New Layer and Delete Layer were cut off at the end of the frame grid's bar in a window 1600 pixels wide. They are now in the Layers panel.
- A Library row dropped under the last layer showed the copy pointer and then did nothing. It now goes on a new layer.
- The layer names in the frame grid did not take drops. A drop there goes on that layer at the Playhead.
- Inside a group opened in place, drops were refused without a word. They now go on the group's own layers.
- A symbol could be dropped only on the Stage, not on a layer.
- A drop could land on a locked layer.
- Ctrl+Alt+1 (Cmd+Option+1) was the key of both View > Interface > Dream and Stage at 100%. Stage at 100% is now Shift+Ctrl+Alt+0 (Shift+Cmd+Option+0).

## 0.51.0 · 2026-12-11

Stronger boundaries between FormMorpheus and other programs on your computer, Compose that moves animated content as one, and a frame grid you can zoom.

### New
- Frames: Ctrl with the wheel (Cmd on a Mac) widens or narrows the frame cells about the frame under the pointer, and Shift with the wheel scrolls along the frames.

### Improved
- Compose: moving, scaling or turning a block with Move and Scale keys now treats it as if it sat in a group of its own. The path and its curves scale and turn with it about the anchor and every key follows, so there is no need to group it first.
- Frames: each layer's header is a band of its own, apart from the tree under it, as on the Dream Timeline. The header holds the layer's blocks and takes drops; keys sit on each block's own row, and a block's row opens into its key channels.

### Fixed
- Timeline: Shift with the wheel did not scroll along the Timeline, and Ctrl with the wheel did not zoom it, on Windows, Linux and with a Mac mouse (#59).
- Compose: scaling a keyed block that had a stretch jumped, a value with no key of its own (a place on a block keyed only on its scale, say) did not change, and turning or scaling left the path as it was.
- Frames: a Library item dropped on a key channel or a group's row could land on another block of the same layer.
- An agent's import read by the window is refused when the file was swapped for another after you were asked, on Linux too.

### Changed
- From source, `./formmorpheus` prints an address with a one-time code. Open that address: only a page opened with the code can take the window's key. A page opened without it says how to get in.
- Outside agents need FormMorpheus's agent key to reach `/mcp`. `./formmorpheus mcp` and the Claude Code entry that `./formmorpheus agents install` writes send it for you; run `install` again to update an older entry.
- The question in the window shows every value the agent sent, in full, and waits 90 seconds. Always allow now covers that one kind of change, for any outside agent, until FormMorpheus restarts, and no longer turns on Allowed. Commands and Comfy generation never offer it.
- An agent's import takes an exact absolute path to a regular file in the library folder, not a link out of it and not a hard link. An export never replaces a file or writes through a link.
- A tool call with an argument the tool does not take is refused with a list of what it takes.

## 0.50.0 · 2026-12-11

The FormAI suite release: Grok as a fifth agent, one-click installs, safer starts on Windows, the family's 26 themes, an interface size, and the AppImage in your applications menu.

### New
- Grok (xAI's Grok Build) is the fifth agent program in the terminal panel, beside Claude Code, Codex, Cursor and Antigravity. Its tab connects to FormMorpheus on its own and asks you to sign in the first time; signing in needs a SuperGrok or X Premium+ plan.
- Install buttons: when Claude Code, Codex, Cursor, Antigravity or Grok is missing, the panel offers Install. One click runs the maker's own installer in a new tab, where you see the command, and opens the program when it is done. View, Install Agent Program has the same five commands.
- The terminal panel opens on Claude Code when it is installed.
- 26 themes: FORM-DARK, and new Paper, Mist, Sage and Blossom light themes. FORM-DARK and the FormMorpheus violet are the look for new people; if you have used FormMorpheus before, your theme and accent stay exactly as they were, and you can switch at any time in Preferences, Interface.
- Interface size in Preferences, Interface: 75% to 150%, or your own size from 50% to 200%, and View, Interface Size with Zoom In, Zoom Out and Actual Size. Ctrl or Cmd with + - 0 still zoom the Timeline and the Stage; you can give the new commands keys of your own in Keyboard Shortcuts.
- The Linux AppImage adds itself to your applications menu, with its icon, the first time it starts, and says so once with a Remove button. Preferences, General, Add to the applications menu turns it off or on at any time.
- The Home side panel opens with the FormMorpheus mark, its name and "by nodemode.ai".
- Every new sentence is translated in all 30 languages.

### Changed
- Text on the accent color turns black or white, whichever reads better, so it stays readable on any accent.
- AMOLED Black is black on every surface, menus, fields and group heads included.
- Ember, Violet Haze, Slate, Mono Ink, Deep Ocean, Rose Noir, Terminal Green and High Contrast are no longer offered in the theme picker; if one of them is your theme, it stays.
- Interface size replaces Interface scale in Preferences; a scale you had chosen there is carried over once.

### Fixed
- Linux AppImage no longer crashes at start on Wayland desktops; it uses the system's Wayland libraries when present; FORMMORPHEUS_BUNDLED_WAYLAND=1 keeps the AppImage's own copies; deb, rpm and Flatpak are not affected.
- On Windows, Claude Code starts when its instructions, a folder with spaces or your first message would have been refused by the command interpreter: the instructions go in a file, paths are shortened, and the message is typed into the tab once it is ready.
- On Windows, the terminal tab starts your shell even when COMSPEC is quoted or gone, falling back to PowerShell, in a folder whose path has spaces.
- The Windows installer stops a running FormMorpheus engine before it replaces or removes files, so it no longer stops on a file in use.
- The Interface scale setting in Preferences did nothing; the new Interface size applies at once.

## 0.49.0 · 2026-12-09

The last of three releases for the Frames timeline: blocks as clips with finite spans, span handles, and clips in the Library.

### New
- In Frames, a new drawing starts as a short clip on the picked layer: 10 frames, or 5 or 1 when the layer has less room. Insert Keyframe or Insert Frame on an empty cell starts one there too (Insert Frame just after a block holds that block instead).
- Drag a block's right edge in the frame grid to lengthen or shorten it. Hold Alt to retime it instead: its keys and drawings stretch or squeeze in proportion, stopping before two of them would meet and at the next block on the layer.
- Save Clip keeps the picked block in the Library with its span, drawings and keys. Dragging a block from the frame grid onto the Library (its tab or its pane) does the same, and the block stays where it was.
- Library rows drag onto the frame grid: a clip or a drawing dropped on a layer goes in at that frame (or right after the block there) and pushes the later blocks on the layer along; an action dropped on a block puts its keys there from that frame.
- Translations of every new Frames string from 0.47.0 to 0.49.0 in all 27 languages.

### Changed
- In Frames, a new drawing no longer runs to the end of the movie.


The second of three releases for the Frames timeline: keys as continuous channel tracks, picked and eased together.

### New
- Lasso keys: drag on an empty part of a key channel, or with Ctrl (Cmd) anywhere in the grid, to pick every key inside, across channels and layers. Shift-click adds or removes one key; a channel's name picks all its keys.
- Drag any picked key and all of them move together, never past their block's ends or onto a key that is not picked.
- Easing buttons in the frame grid's bar set the easing of all picked keys, and light up when they share one. The key menu's easings and Delete Key also act on all picked keys.
- Save Action keeps only the picked keys when some are picked, so one property or a few keys become a named action.

### Changed
- A key channel draws as one continuous track: a band over the keyed stretch and the easing's shape between each two keys (dashed and flat for Hold). Each key's mark shows its easing: diamond for Linear, circle for a smooth ease, square for Hold.

## 0.47.0 · 2026-12-09

The first of three releases that bring the Frames timeline closer to a channel and layer-tree timeline, from the same tester's suggestions.

### New
- The frame grid's layers are a tree. A layer opens into its key channels and a row for each group or character on it, and a group opens into its own layers, indented, at the frames they play at. Names and order are the Dream Timeline's.
- A layer inside a group is picked through its group, as on the Stage, and a part picked on the Stage opens the tree down to it. Properties, the key channels and the frame commands work on that part.
- Remove Keyframe (Shift+F6): takes out the picked key, or the keys and the drawing that start at the Playhead, and leaves the block's span alone.
- Right-click on a Flipbook offers Edit Flipbook, on a Vector drawing Edit Drawing, on a group Show Its Layers.

### Changed
- Vector drawings and Flipbooks show their drawings as cels with a small white square where each starts (outlined when empty) and a line while it holds, in place of the numbered dots.

## 0.46.0 · 2026-12-09

Frames becomes a channel timeline for frame-by-frame and keyed animation, from a tester's report on 0.45.3.

### New
- The frame grid's bar has the Compose, Perform and Keyframe modes, so you no longer go back to Dream to change mode. Switching to Frames from Compose starts you in Keyframe.
- A layer with keys opens into one row per animated lane (the arrow before its eye, or right-click > Show Key Channels). Drag a key diamond to move it in time, right-click it for its easing or Delete Key, or press Delete.
- Vector drawings and Flipbooks show each drawing as its own numbered exposure, frame by frame.
- Blank Keyframe (F7) starts an empty drawing at the Playhead in a Vector drawing or a Flipbook.
- Delete Layer: the bin button in the bar, and a right-click menu on each layer with Rename, Duplicate, Show Key Channels, New Layer and Delete Layer.
- An Objects tab beside Properties lists what is on the current layer: its blocks, the drawings of a Vector drawing or Flipbook, and the parts of a group. Click one to pick it or go to it.
- The Library keeps what you save: Save Action keeps a block's keys to put on any block again, from the Playhead; Save Drawing keeps a Vector drawing, Drawing or Flipbook with all its drawings to place again.
- A shape bar over the Stage in Frames: Add, Subtract, Clip, Merge and Blend for picked shapes in a Vector drawing, Weld and Split for strokes, and Raise and Lower for shapes or a block's layer.

### Changed
- Clicking a layer's name now also picks its block at the Playhead, so the layer, the block and Properties agree.
- Insert Keyframe sets the key, switches out of Compose, opens the layer's key channel so the key shows, and says what to do next.
- In Compose, a block with keys keeps its box on the picture it draws, and dragging, scaling or turning it moves its whole motion. Typing a value in Properties in Compose does the same.

### Fixed
- Insert Frame and Remove Frame now work at the Playhead: the drawing there holds one frame longer or shorter, and the keys and blocks after it move with it. Before, they only lengthened or shortened the block at its end, which showed no change when the block ran to the end of the movie.
- In Compose, the box of an animated block no longer comes away from the picture, and moving or resizing it now changes the block.

## 0.45.3 · 2026-12-09

### Changed
- Dragging the Playhead past the left edge of the Timeline now scrolls the Timeline back, faster the further you go, until it reaches the first frame; past the right edge it scrolls on to the last frame. The Playhead stays in view the whole time and never goes under the track headers. This works on the Ruler, the Camera lane and the Frames grid, and your zoom is kept.

### Fixed
- On Windows, the app could keep showing an older interface after an update (the About box shows the interface version beside the engine version). The interface is now checked for changes each time the app opens. If yours still shows an older version after updating, press Ctrl+Shift+R in the window once.

## 0.45.2 · 2026-12-09

### Fixed
- Dragging the Playhead in the Camera lane, the strip just under the Ruler, now also stops at the first and last frame you can see. In 0.45.1 only the Ruler and the Frames grid did, so a drag that began on the Playhead line under the Ruler could still run past the left edge.

## 0.45.1 · 2026-12-08

### Fixed
- Dragging the Playhead on the Ruler or the Frames grid now stops at the first and last frame you can see, at both ends, instead of running past the left edge into frames scrolled out of view.

## 0.45.0 · 2026-12-08

An HTML page with buttons, and the release of everything from issue #44: the Dream, Frames and Board interfaces, vector drawings, symbols and the Board. The notes for 0.41.0 to 0.44.0 below are part of this release.

### New
- File > HTML Page saves the movie as one web page that plays by itself in any browser. Nothing else needs uploading with it, and it has its own play and pause button.
- Button symbols come alive in that page: Over while the pointer is on them, Down while pressed, and a click that plays or pauses, goes to a marker, or opens a link.
- For a Button instance, Properties adds Shows, to see and draw its Up, Over, Down or Hit frame in place, and On click.

### Fixed
- Properties no longer shows a Graphic's Play row on a Button.

## 0.44.0 · 2026-12-08

Board: plan the movie as story panels, then turn them into scenes. Part 4 of the work for issue #44.

### New
- Board, a third interface (title bar, View > Interface, Ctrl+Alt+3), on the desktop and the iPad.
- Panels with a sketch pad (pen pressure, color, pen size, Undo Stroke, Clear Sketch), a note, dialogue and a length in seconds. Add Panel puts a new one after the picked one; the arrows move a panel earlier or later.
- Make Scenes turns the board into scenes named after each note, with every sketch on a Board track for the panel's length. Play it or export it as your animatic; making scenes again replaces the last Board track.
- Contact Sheet saves every panel as one picture with its number, length, starting frame, note and dialogue.

## 0.43.0 · 2026-12-08

Symbols: make a piece of animation once, place it as often as you like, and change every copy at once. Part 3 of the work for issue #44.

### New
- Convert to Symbol (F8) makes the picked blocks a symbol, and they become its first instance. A Graphic follows the movie's time (Loop, Play Once or Single Frame, from a first frame you choose); a Movie Clip runs its own frames over and over.
- Button symbols, with Up, Over, Down and Hit frames, are an option: Preferences > General > Symbols. They show their Up frame until the HTML export arrives.
- Edit Symbol in Place opens an instance: in Frames the frame grid shows the symbol's layers, in Dream the Timeline opens it. A change you make inside one instance shows in all of them, in one undo step.
- Break Apart (Shift+Ctrl+B) turns an instance back into a plain group. Add Frame Label names a frame of a symbol's timeline.
- The Frames Library lists symbols first, with a picture of each. Drag one onto the Stage to place it there, double-click to place it at the Playhead, right-click to rename, duplicate, change its type, save it or delete it. Content > Delete Unused Symbols clears the ones nothing uses.
- File > Symbol as File saves a symbol as a .fmsym file, with the symbols it places and the pictures they use; File > Symbols from File brings them into another movie.

### Fixed
- Drawing on a Vector drawing inside a group now draws where the group shows it, at the group's own time.

## 0.42.0 · 2026-12-08

Vector drawings: lines and shapes that stay sharp and stay editable after you draw them. Part 2 of the work for issue #44.

### New
- Vector Drawing, a new kind of block (Content > Vector Drawing, or the Brush in the Frames tools column). Your painted Drawings are unchanged; the two sit side by side.
- Its editor opens on the Stage with Vector Brush (B) whose width follows pen pressure, Stroke Eraser (E), Select Strokes (V) to pick, move, recolor and delete, and Edit Points (A) to bend a stroke by its points.
- Fill (K) fills the closed area under the click. Fill gaps lets lines that nearly meet still close an area, and a notice says when nothing closed is under the click.
- Add, Subtract, Intersect and Exclude join the picked strokes and fills into one fill.
- A vector block holds drawings in time: New Drawing (F7) and Copy Drawing (F6) start one at the Playhead, the arrows step between them, and Onion skin shows the ones before and after. In Frames, F5 makes a drawing last a frame longer and the frame grid marks where each starts.
- File > SVG as Vector Drawing brings an SVG in as editable strokes and fills, holes kept; File > Drawing as SVG saves the drawing at the Playhead.

## 0.41.0 · 2026-12-08

A second way to lay out the window, for frame-by-frame work: Frames. The window you know is now called Dream, and stays as it was. Part 1 of the work for issue #44.

### New
- Dream and Frames, switched at the right of the title bar or from View > Interface (Ctrl+Alt+1 and Ctrl+Alt+2). Both show the same movie; each movie remembers the one it was last open in, and Preferences > General > New movies sets the one new movies start in. The iPad stays in Dream.
- Frames puts a tools column beside the Stage (Selection, Rectangle, Ellipse, Polygon, Star, Line, Pen, Brush and Text), Properties and the Library in a column on the right, and a frame grid under the Stage.
- The frame grid has a row per layer with its eye and lock and a column per frame. Dots mark where a block's picture changes: its first frame, each key, each new drawing of a Flipbook, and a hollow dot for an empty drawing. Click a cell to go there and pick the block; drag a block to move it in time; double-click to open it.
- Insert Keyframe (F6), Insert Frame (F5) and Remove Frame (Shift+F5) work on the block at the Playhead.
- Properties shows and sets the picked block's name, place, scale, turn and opacity at the Playhead, and sets a key when the block has keys. The Library lists the movie's drawings, groups and characters, and media, with how often each is used.

## 0.40.0 · 2026-12-08

AI Voice no longer leaves you guessing, and you decide where its 500 MB go.

### Fixed
- Speak in the AI Voice card could stay dark with nothing said why, on both tabs. A line under it now says what is missing: a movie to open, the key to save on the Online tab, the setup to finish, a voice app's address, or text to type. The card no longer waits up to a minute for a hunt for Python before showing anything.
- The built-in voice's download carries on after a dropped connection: it tries again by itself, picks up where it stopped, and keeps what it has if it still cannot finish, so the next try does not start over.
- The setup note gave about 400 MB; it is about 500 MB (a 340 MB voice model and its runtime), and now says so.

### New
- The card shows where the built-in voice is kept, how much room it takes and how much is free on that drive, before you set it up and after. Show folder opens it; Change folder... moves it to a folder of your own, on another drive if you like (the listening model for subtitles moves with it); Use the default folder brings it back.
- Remove the built-in voice is there whenever it has files, so a setup that broke half way can be cleared for a fresh install.

## 0.39.0 · 2026-11-29

A Comfy server can now make video for your movie. Create · Generate with Comfy... sends pictures from the Timeline to it and brings the result back on new tracks. It is for the desktop; the iPad app does not have it.

### New
- Generate with Comfy... in the Create menu has seven modes: a fluid shot from the keyframes of a Flipbook, Animate a drawing, Erase on a video, Add to a video, Relight a video, Matte and Upscale. Erase, Add and Relight use a drawing painted over the video's first frame to say where to work. The card says in a sentence what to select until it fits.
- The card shows the place in the queue, then a progress bar with a preview picture, with Cancel and Retry with another seed. The result lands on new tracks at the start of the source block, with a mask track when the mode makes one, in one undo step. A video made this way keeps a note of its workflow and seed in the movie file.
- Preferences has a Comfy page: the server's address (a Comfy server on this computer by default, or `FORMMORPHEUS_COMFY_URL`), Test, and an optional sign-in key kept in this computer's keychain and sent only to that server.
- When the server is not ready, the card lists what it lacks in plain words: the pack to install, the nodes, or each model with its size and the folder to put it in. Comfy-FormBridge-Suite must be installed in the server's `custom_nodes` folder.
- Outside agents can check the server and follow its jobs, and `comfy_generate` makes video with your approval in the window, using the blocks you have selected. See Agents in the manual.
- A long menu shows a soft fade and a small arrow at its bottom while more items are below, and they go once you reach the last item.

### Improved
- A movie file whose note of where a video came from is damaged still opens; the note is dropped and the video stays.

### Fixed
- Windows and Linux: menus from the menu bar, their submenus and right-click menus such as the Stage menu no longer cover the menu bar. They stay at most three quarters of the window tall and scroll; right-click menus still open at the pointer.

## 0.38.1 · 2026-11-29

A fix release: saving, importing, settings and outside agents are more careful, and outside agents keep asking on a computer with no system keyring.

### Changed
- On a computer with no system keyring, such as some Linux setups without a secret service, Allowed for outside agents cannot be sealed, so it is not offered. Outside agents ask each time, the question in the window has no Always allow, a stored Allowed reads as Ask, and Preferences says why. With a keyring nothing changes.
- Windows: an agent program that starts through a `.cmd` or `.bat` file and is not an npm install refuses a word with a character the command interpreter treats as special, and the message says to pass long text through standard input or a file.

### Fixed
- A save never replaces another movie whose name differs only by case, by the way an accented letter is written, or by characters the library cleans from names. A new, adopted or duplicated movie takes a name no other movie has.
- An import reads only the file you give it, and a file that is a list of other files, such as a playlist, is refused.
- A setting changed while a library folder is copied, or at the same moment as another setting, is kept.
- Windows: an agent program installed with npm starts directly and gets its words exactly as given, also when its path has a space.

## 0.38.0 · 2026-11-28

The iPad app gets AI Voice, listening for subtitles and My scenes, and its touch targets and Timeline top row are fixed. The iPad additions are new and wait for their check on the device; the list is in `docs/ios/BUILD.md`.

### New
- iPad: AI Voice is on. The Online tab speaks with your own key, kept in the iPad's Keychain. The Offline tab says the built-in voice needs a computer, and Voice app speaks through a speech server on a computer on the same network, by address or by a `.local` name. Only an address on your own network is accepted, and the iPad asks once for local network access.
- iPad: Subtitles from this sound uses the iPad's own speech recognition, on the iPad only, with no model to download. A language the iPad cannot recognize on the device is refused. The iPad asks for permission the first time.
- iPad: My scenes are kept in the Scenes folder of the FormMorpheus folder in Files, with Save as Scene, rename and delete. A deleted scene is listed by name in Recently Deleted and Restore puts it back.
- iPad: Walk To Here is a touch and hold on the spot on the Stage; the character that was selected when your finger went down walks.

### Improved
- iPad: the Build panel, the scene strip, the AI Voice and Subtitles cards, Save as Scene and the Character Builder's view switch have 44 px touch targets.
- iPad: held upright, the Timeline's top row no longer overlaps, and the AI Voice card scrolls inside the window, stands above the on-screen keyboard and does not open it by itself.
- A track with no name shows the name of its first content in the Camera tab's Depth list.

### Known issues
- iPad: still not there are the built-in voice, Save to a chosen folder in Export, outside agents and the terminal panel, and Pen Link.

## 0.37.0 · 2026-11-27

The Build panel grows to seven tabs, with Props and Effects added, and a character can turn, walk, stand in more scenes, and sit in a scene of your own.

### New
- Props is a new tab in the Build panel, with 49 objects in three styles (Flat, Outline and Stick) and eight categories, and a search box. A click adds one at the Playhead on a new top track, standing on the floor guide when the movie has one. Content, Add Prop... opens it.
- A character made in the Character Builder can face front, three-quarters, side or back, and be flipped. Use the View row in the builder, Content, Character View, the content's right-click menu or the Characters tab. Its keyframes, actions and lip-sync stay, and it is one undo step. The side view is a near profile, and the starter actions are drawn for the front view.
- Right-click the Stage and choose Walk To Here to walk the selected character to that spot, or use Content, Walk for Walk In from Left, Walk In from Right, Walk Off Left and Walk Off Right. It faces the way it goes and plays once. A walk that would run past the end of the character's block is refused with a sentence.
- Effects is a new tab in the Build panel: Rain, Snow, Fog, Blowing Leaves, Dust, Confetti, Fireflies, Bubbles, Sun Rays, Sunset Glow, Night, Spotlight and Lightning. A click lays one over the whole movie, and In this movie sets its strength, where it starts and where it ends. They are drawn under the subtitles, also in every export.
- The Camera tab has Camera moves: Push In, Pull Out, Pan Left, Pan Right, Tilt Up, Tilt Down, Push In on Selection, Whip Pan, Slow Drift, Shake and Reset Camera Here, each for 0.5, 1, 2 or 4 seconds. A click writes camera keys from the Playhead and plays once, in one undo step. The transitions there are tiles with moving diagrams.
- A scene strip above the Timeline cuts the movie into named scenes. Click a card to go to it and double-click to rename it. Its menu has Focus on Scene, Duplicate Scene, Move Scene Earlier and Later, Add Empty Scene After, Delete Cut, Keep Content, and Delete Scene and Content. Content, keys, markers, subtitles and effects go with their scene.
- Movie, Save as Scene... keeps the tracks you tick as a scene of your own. My scenes in the Scenes tab lays one behind everything in a movie with a click, and the three dots rename or delete it. A deleted scene waits in Recently Deleted. They are kept in the Scenes folder of the data folder.
- Depth is easier: the Track menu has Depth with six steps from Far background to Close foreground, and the Camera tab lists the picture tracks with Spread Tracks by Depth and Flatten Depth. The camera moves far things less.

### Improved
- Five more starter scenes join the five: Office, Castle Hall, Space Station, Beach and Living Room. A starter character added to a movie of another size than 1920 by 1080 now stands at the scene's size.
- Walk in place is now a walk with planted feet.
- A character you made in the builder and saved has Edit in Character Builder in the Characters card.

### Fixed
- A double-click now picks a character's part where it is drawn, so lower legs, forearms and brows can be picked.
- Update from Source brings in a part hidden in the vector app as hidden, and shows it again when the file shows it. A part you hid in FormMorpheus stays as you set it unless the file changed.
- Scene effects and subtitles stay visible while you drag content on the Stage.

## 0.36.0 · 2026-11-27

A Build panel beside the Stage puts characters, actions, scenes, Create and Camera in reach, the three modes move into the Timeline's top row, and you choose where exports go.

### New
- View, Build Panel opens a panel beside the Stage with five tabs: Characters, Actions, Scenes, Create and Camera. It remembers whether it is open and which tab you were on, starts closed on a window narrower than 1100 px, and shows only while a movie is open in the editor.
- Characters lists New Character..., your saved characters under Mine and the Starters. A click adds that character to the movie at the Playhead.
- Actions lists the actions for the selected character, and a click applies one, which plays once. Scenes lists the starter scenes, and a click adds one behind everything in the movie, with Background Color... under them.
- Create has the rows of the Create card, and Camera has Camera mode and the transitions.
- A Preview button in the Timeline's top row plays the movie from the first frame, full screen. Escape leaves.
- In Export, a Save to row under the tabs shows where exports go. Choose... picks a folder, Ask every time shows a save dialog for each export, and Forget folder goes back to this browser's download folder. A file in a chosen folder is never overwritten: a taken name becomes "name 2". Every export is still also kept in the Exports folder of the data folder.

### Changed
- Compose, Perform and Keyframe are a compact switch in the Timeline's top row, after the Theater and Camera mode buttons, instead of a large pill over the tracks. On a narrow window only the icons show.
- The Advanced checkbox Choose a folder to save to is now the Save to row.

## 0.35.0 · 2026-11-27

The new cards speak your language, and the manual answers the questions of a first session.

### Improved
- AI Voice, Subtitles and the menus and notices added since 0.31.0 are now in all 27 languages the app has, not in English only.
- The manual says where the data folder is on Windows, macOS and Linux, and that it is not the folder the app is installed in.
- The manual has a short walkthrough, Make a character talk: a voice from a recording, a sound file or AI Voice, then Lip-sync, then subtitles, and which of those steps happen by themselves.
- The manual explains Frame A and Frame B in the Character Builder, how to start a new character from an existing one through an SVG, what Theater is, and how track order decides what is in front.

## 0.34.0 · 2026-11-27

Fixes from a tester's first session with Movie projects: the selection box, the right-click menu, actions, the Character Builder, the SVG round trip and starter scenes.

### New
- Right-click on content on the Stage opens that content's menu. Before, only the Stage's own menu opened.
- The content menu has Apply Action... for a character, which opens the action list where you clicked, and an Arrange group: Bring to Front, Bring Forward, Send Backward and Send to Back. Each moves the content's track and is one undo step.
- After an action is applied or swapped it plays once from its start and the Playhead goes back. A notice and the status line say "{action} applied to {character}".
- An action's strip on the Timeline can be made longer or shorter by dragging either edge, on a selected character block. A loop plays for the new length, a one-shot is cut when shortened and holds its last pose when made longer, and a strip stops at a neighbouring action. One undo step, Action Length.
- Content, Add, Add Starter Scene to This Movie... puts a starter scene's backdrop and props behind everything in the movie that is open, fitted to its size, in one undo step. The floor guide is taken only when the movie has none.

### Improved
- The Character Builder's roster starts with a group, Mine, that lists the characters you saved. Save to Characters shows the new one there at once, marked, and picking one opens it again. Add to Movie now closes the builder.
- In the starter scene chooser a click picks a card and the button (Create, or Add to Movie) takes it. A double click takes it at once.
- The Theater button has a back chevron and says "Theater: back to your movies" with its shortcut.
- A menu is never taller than the window and scrolls inside itself, and long menus use compact rows.

### Fixed
- The selection box of a character, a drawing and other content was nearly as big as the movie frame. It now hugs what is drawn: the character, or the drawing's ink.
- A click on empty Stage inside an old big box selected that content, and a drag on the selected content could select something else instead. A click now picks what is under the pointer, and a drag that starts on the selected content moves it.
- Side nodes on a character or group squeezed it. They now scale it whole and keep its proportions (Alt still stretches one way).
- A character's block on the Timeline showed grey lines instead of the character. It now shows the character's picture along the block, like a drawing or a picture does.
- Block names on the Timeline were hard to read in the light themes. They now sit on a plate in the panel's own colour.
- Choosing a command in the command search with Enter also pressed whatever the command gave focus to, so a card such as Characters opened and closed at once. The Enter now ends at the search.
- Movie settings was cut off at the right edge. Nothing is cut off now, and long labels wrap.
- Character as SVG for Vector App wrote parts in the wrong order, so back hair could land in front of the face, and importing the file back dropped parts and shapes hidden in the vector app. The file now lists the parts back to front as the Stage draws them, and the import keeps that order and keeps hidden parts and shapes hidden.

## 0.33.0 · 2026-11-27

Subtitles: tick one box and the words of your movie are drawn on the Stage and in every export.

### New
- A new Subtitles card (Content, Add, Subtitles..., and under More in the Create card). Tick Show subtitles in the video and the lines are drawn on the Stage and in every export.
- One look for all lines: font, size, position (top, middle or bottom), text color, and a dark band behind the words. Each change is one undo step.
- AI voices add their subtitles by themselves when they speak, from the words and sentence timing each spoken sound already keeps. From AI voices makes them again for sounds spoken earlier.
- Subtitles from a recording or a sound file: select its block on the Timeline and press Subtitles from this sound. Listening runs on this computer in the built-in voice's runtime with a model of its own, a one-time download from the card, and your sound is sent nowhere.
- Lines can be edited in the card (text, start and end), added at the Playhead and deleted, each one an undo step.
- Import a .srt or .vtt file, and export the lines as .srt or .vtt.
- Agents can read a movie's subtitles (`list_subtitles`) and ask you to change them (`set_subtitles`, which asks first in the window).

### Known issues
- The Subtitles card's labels are in English only for now.

## 0.32.0 · 2026-11-27

AI Voice: type what to say, choose a voice and press Speak, and the spoken sound lands on the Timeline.

### New
- A new AI Voice card (Content, Add, AI Voice..., and under More in the Create card, next to Record sound...). Type the words, choose a voice and press Speak: the sound lands on the Timeline at the Playhead on a sound track, like any sound, so fades, pan, Lip-sync onto a character's mouth and export all work on it.
- A built-in voice that works offline. Kokoro runs on this computer with no account and no internet after a one-time setup from the card, which needs Python 3.10 to 3.13 on the computer and downloads the voice model, about 340 MB, checking the download. It has 54 voices with American and British English first, a speed from 0.5 to 2, and the card can remove it again.
- Any voice app on this computer that answers the common speech API can speak, which is how a cloned voice is used: clone the voice in that app, start it, press Check in the card and pick its model and voice. The default address is http://127.0.0.1:8080, and only an address on this computer is accepted.
- An online voice (ElevenLabs) on the card's Online tab, with your own key kept in the system keychain and text of up to 2000 characters. Your text is sent to that service only when you press Speak on this tab.
- Each spoken sound remembers its words and the timing of each sentence inside the movie file, for the subtitles coming in the next version.
- Agents can list the voices that are ready (`list_voices`) and ask you to speak a line onto a movie's Timeline (`add_voice`, which asks first in the window).

### Known issues
- Subtitles in the video are not in this version (they come in 0.33.0), and the new card's labels are in English only for now.

## 0.31.0 · 2026-11-25

The Character Builder in every language, and the finishing touches on characters and actions.

### New
- The Character Builder, the 26 starter characters, the new outfits, hair styles and kinds, and the starter actions Run, Dance, Talk and Cheer are translated into all 27 full languages, with Mexican Spanish and Canadian French words where they differ.
- The manual covers the Character Builder, a built character's parts and what each follows, Edit in Character Builder, the 26 starters and the twelve starter actions, with a section New in 0.31.0. The README lists them, and the iPad build guide has a check for this version.

### Improved
- The Character Builder lays out right to left in Arabic, keeps long slider labels clear of the slider, and shows a character's full tag on its tile.
- Clothing trim, body frame, height and head size each have their own word in every language, apart from trimming a clip, a movie frame, a shape's height and an arrow's head.
- Starter character names stay as written in every language.

### Fixed
- Windows: the app no longer opens to a black window on PCs where another program has changed the file type the system gives to `.js` files. The window's scripts, styles, pictures and fonts are now always served with their own types.
- Characters added to a plain movie at full size stand far enough apart, so two never touch.
- A starter action placed on a built character before 0.30.0 clears and swaps without leaving its old keys.
- A starter action never writes over your lip-sync: it fills only frames that show Rest, and clearing it gives back only the frames it set.
- Laying one action into the middle of a looping one eases the loop out and back in instead of snapping the arms.
- A looping action shortened below its ease plays its moves instead of standing still.
- An action file keeps one mouth shape per frame.

## 0.30.0 · 2026-11-25

Characters made in the Character Builder move the way they were designed to, and four new starter actions.

### New
- Starter actions Run, Dance, Talk and Cheer. Talk moves the head, brows and a hand and steps the mouth through its shapes; Run, Dance, Cheer, Wave Hello and Jump open the mouth too.
- On a character made in the Character Builder, the starter actions use its forearms, shins, feet, eyes, brows, hair and shadow: Idle breathes and blinks, Walk in place lifts each leg, Wave Hello waves from the elbow and wrist, Jump crouches and reaches. A fox's or dino's tail swings with the hips. Sit lowers the character with its feet on the floor, and Nod, Shake head and Point move the head and arms once.
- Looping actions (Idle, Run, Dance, Cheer) ease in from the rest pose at the start of their span and back out at the end.
- An action's ease and its mouth shapes travel with it through Export Action, Import Action and Save as Action.

### Improved
- The starter actions on Kofi, Ines, Marisol, Bram and Noor and on your own SVG characters are unchanged, and a starter no longer notes a part such as a forearm or hair that a character does not have.

## 0.29.0 · 2026-11-25

Eight new starter characters and the pieces they wear, for 26 starters in all.

### New
- Starter characters Dev (the gamer), Walt (the grandpa), Sami (the medic), Amara (the librarian), Jade (the drummer), Pip (a woodland fox), Rex (a little dino) and Sprig (a garden sprite), in View, Characters and in the Character Builder.
- In the Character Builder: three outfits (Varsity Jacket, Cardigan, Scrubs), three hair styles (Short Curls, Long Braid, Mohawk) and three kinds (Fox, Dino, Sprout). The fox and the dino have a tail, a part of its own that follows the hip. For a dino or a sprout the hair colour paints its crest or its leaves; a fox shows a tuft between its ears when you choose a style.
- Each kind dims the face options it does not draw.

## 0.28.0 · 2026-11-25

Thirteen more starter characters, ready to add or to change in the Character Builder.

### New
- Starter characters Maya, Ingrid, Zuri, Mei, Rosa, Leo, Karl, Arjun, Finn, Otto, Bolt (a robot), Zib (a visitor from space) and Moss (a friendly monster) join Kofi, Ines, Marisol, Bram and Noor in View, Characters. Each row shows the character's figure and what they are (The optimist, The executive, ...). Add to Movie, a drag onto the Stage or the Timeline, and a starter scene's floor and spots work for them as for the drawn starters.
- Open in Character Builder on their row starts the builder from that character. A placed one opens in the builder from its menu too.

### Fixed
- Update from Source on a character made in the Character Builder drops its recipe, so the builder no longer offers to paint the recipe over the parts from your file.
- In the Character Builder, Ctrl+Z no longer mixes two looks, a colour change redraws only its own picture, the dialog fits a window 560 tall, and the note after Add to Movie names the character added.

## 0.27.0 · 2026-11-25

The Character Builder: make a character by choosing, not drawing.

### New
- Character Builder... (Characters panel, Build a character; the command palette; the Content menu). Pick a preset, then shape it on a live preview: name, kind (person, robot, alien, monster), skin, height, build, shoulders, head size, frame A or B, eye colour, jaw, lashes, blush, freckles, earrings, glasses, facial hair and lip colour on Look; 13 hair styles and their colour on Hair; 13 outfits with a colour for each of their three parts on Outfit. Randomize makes a new look, and Reset goes back to the preset.
- Add to Movie puts the character in the movie standing on the floor, in one undo step. Save to Characters keeps it in Mine with its recipe.
- Edit in Character Builder... on a built character's menu opens it with its recipe. Apply changes it in one undo step and keeps its keys, actions and lip-sync; pieces the new look no longer has are hidden with their keys and come back when they return.

## 0.26.0 · 2026-11-25

FormMorpheus can make characters from a recipe, the groundwork for the Character Builder.

### New
- Characters built from a recipe of body, face, hair and outfit, drawn in one consistent style: 13 outfits, 13 hair styles, four kinds (person, robot, alien, monster), and sliders for height, build, shoulders and head size. A built character is a real character: a part for each piece (hip, body, head, eyes, brows, mouth, upper arm, forearm and hand, thigh, shin and foot on each side, hair, and the outfit's extra pieces), each following the part it hangs from, with a pivot at every joint.
- A built character's mouth is a mouth chart of the eight shapes, drawn to match its face, so Lip-sync from Sound works on it at once.
- A built character keeps its recipe. Building it again with a change keeps its keys, actions and lip-sync. A piece the new outfit or hair no longer has is hidden with its keys kept, and comes back when it returns.

## 0.25.0 · 2026-11-25

FormMorpheus gets characters: draw the parts in a vector app, animate them with ready actions, and keep the art and the animation in step.

### New
- Characters from SVG. An SVG with one group per body part opens as a character: a Group with a named part for each group, a part inside a part parented to it (turn an arm and its hand follows), and a pivot where you drew a mark with the id `pivot` or at the middle of the part. A part that holds text, pictures, filters or masks opens as a picture, and the notice names it. A character shows a person glyph on its Timeline chip.
- Content, Make Character... turns a Group you built by hand into a character, with its inner blocks as the parts and a mouth chart Flipbook as its mouth.
- View, Characters: a panel with Starter characters and Mine. Save to Characters keeps a character in your Characters folder, Add to Movie (or a drag onto the Stage or the Timeline) puts an independent copy in any movie, and Rename and Delete work on your own. Deleted characters go to Recently Deleted, where they show as characters and restore into Characters.
- Starter characters: Kofi, Ines, Marisol, Bram and Noor, original and drawn for this release, each with its part names, a pivot at every joint and a mouth chart of eight shapes.
- Lip-sync from Sound... lists your characters first, as "Kofi (character)", and writes into the mouth inside the character.
- Actions: apply, swap, clear and save named motions on a character (Content, Actions). An applied action shows as a labelled strip on the character's block; press a strip to swap it or clear it. Keys outside it are never touched, and each change is one undo step.
- Eight starter actions work on any character with the usual part names: Idle, Nod, Shake head, Wave Hello, Point, Walk in place, Jump and Sit. They fit each character's size and facing, and an action starts from each part's rest pose. A part the character lacks is skipped and named in the status line.
- Picking one part: double-click a character on the Stage, or open its block on the Timeline in Compose and press a part, to pick the part. Click another part to pick it, press on the character away from the parts to go back, and Escape to leave. Move, rotate, scale, pivot and keys then apply to that part only, with its lanes under the character in Keyframe mode.
- Content, Use as Mouth Chart... gives any character a mouth from an SVG of the eight mouth shapes. An SVG character with a mouth chart group inside gets its mouth when it opens. A mouth rests on its Rest drawing until Lip-sync from Sound writes shapes.
- `.fmact` files: Export Action... saves an action, and Import Action..., Import or a drop adds it to the selected character.
- Starter scenes: File, New from Starter Scene... opens Corner Street, Park, Kitchen, Classroom or Stage as a new movie, with a track for each layer, the scene's camera and a floor guide. The props are drawn to the starter characters' scale. A starter character added to it stands on the floor at half size, each one at its own spot so two never land on each other. In any other movie, starter characters and your own also each take their own spot across the frame, keeping their size and height.
- The vector link: File, Round Trips, Character as SVG for Vector App... saves the character as an SVG with one group per part and a pivot mark for each, and in the desktop app links it. When the file is saved in your vector app, the character updates by itself, parts matched by name, keeping its keys, parent, bones and actions. New parts are added on top; parts gone from the file stay, marked red, with "Not in the source file" in the status bar, and lose the red when they come back. A highlight you gave a part is kept. A link is followed by itself only when this computer made it, in the desktop app; a link that came in a movie from elsewhere waits for Relink Source... once.
- On a character's menu: Update from Source... (pick the file again), Unlink Source and Relink Source....
- Outside agents: `list_characters` reads your Characters library, and `add_character` puts a copy of a saved character in a movie, after you say yes in the window.
- iPad: a Characters folder in the Files app holds your saved characters, with Recently Deleted. SVG drawings and `.fmact` files open from Files. The iPad has no automatic update from a vector app: Update from Source... picks the file again.

### Improved
- The iPad build guide opens from Help in the app as well as on GitHub, and has a step by step check for this version.

### Changed
- SVG files open. They did not open before; now each one becomes a character. An SVG with no groups opens as one part for each run of loose shapes, not a track for every shape. A drawing with groups named for the mouth shapes opens as a Flipbook that Lip-sync recognises.
- The iPad documents tell what is true: the iPad app is a beta that you build yourself, built and run on an iPad Pro 13-inch (M5) with Apple Pencil Pro on iPadOS 26.3, where drawing, squeeze, barrel roll and hover were checked. The README, the manual and the build guide said it was not built or was coming.
- "Coming from another animation app" in the manual covers scene-based apps: bring the movie over as MP4, WebM, GIF or numbered PNG frames, and your own art as SVG, PNG or PSD. Another app's characters and scenery cannot be brought over.

### Fixed
- The manual had no section on Transitions. It now explains the four kinds, the direction of Wipe and Push, Dip to Color's color, the length and where a transition sits.
- Actions: a swapped action, or one applied over In and Out, stays inside its span. Touching actions keep their own keys, and Walk in place swings each arm against the leg on its own side.
- Save to Characters asks before replacing a name that cleans to a saved one, and closing the question saves nothing. A saved character holds no link to anything outside it, and posters of saved characters show.
- SVG: a group hidden in the file (hidden or not displayed, as many vector apps hide a layer) arrives hidden with its art, and `preserveAspectRatio` places the drawing as the file says.
- Lip-sync lists two copies of one character apart, and a character's mouth rests on Rest instead of cycling through the shapes.
- Recently Deleted keeps a movie and a character of the same name, deleted together, each in its own place.

### Under the hood
- The desktop engine answers `/api/characters` and, for a linked SVG, `/api/files/stat` and `/api/files/source`. The last two take only an absolute path to a regular `.svg` file of at most 20 MB, and need the window's key.

## 0.24.0 · 2026-11-23

FormMorpheus has a test suite. Nothing in the app changes.

### Tests
- Interface: unit tests in `frontend/tests/unit`, run by vitest with happy-dom. They cover the animation engine, its effects and GPU bookkeeping, the paint engine, file input and output, export, media, the platform layer, the agent dock, the app shell, the interface's own logic and the translation tables.
- Engine: tests in `backend/tests`, run by pytest against the FastAPI app in process. They cover the loopback and origin guard, the window key, the page policy, start-up, the library, export jobs, the MCP surface, agents, brushes, fonts, ideas, Pen Link, ffmpeg handling, the remaining routes and the repository's own scripts.
- One test holds every version site to the same version.

### Running them
- `./formmorpheus test` runs both layers; `./formmorpheus test interface` and `./formmorpheus test engine` run one.
- CI runs both on every push and pull request, in a new `tests` job.
- `docs/TESTING.md` says how to run the tests and what a test must do.

### Not covered
- The desktop shell (Rust) and the iPad app (Swift) have no tests yet. Code that needs a real GPU, real codecs or a real browser is left to the window check.

## 0.23.3 · 2026-11-22

The repository has the family's community files. Nothing in the app changes.

### Documents
- `CODE_OF_CONDUCT.md`: how people in the project treat each other, and where to report.
- `CONTRIBUTING.md`: how to set up, the checks to run before a pull request, how changes land, and the rules on licences and other people's IP.
- `SECURITY.md` names the latest release as the supported one, as the other Form apps do, so it does not go stale with each version.
- The README points to all three.

## 0.23.2 · 2026-11-22

A fix release for the builds: the Mac and Linux apps finish building, so this is the version that gets published.

### Fixed
- macOS: Apple accepts the app for notarization. The engine now carries its Python library once, as a plain file signed for where it sits. Before, a second copy inside a framework folder had a signature that did not hold there, and Apple refused the app.
- macOS: a build stops early, with the reason, if a file in the engine would not pass Apple's check where it sits.
- Linux: the build goes on when one of the GStreamer plug-in sets is not installed on the computer that builds it; that set is left out of the AppImage and the build log names it. Before, the build stopped right after freezing the engine, without a message.
- Linux: the AppImage no longer carries GStreamer's two text-art video outputs, nor the S-Lang, GPM and ncurses libraries they brought with them.

## 0.23.1 · 2026-11-22

FormMorpheus is called by its name, in every language, and says plainly what it ships.

### Changed
- Messages, Help, About, the menus and the Pen Link page write the app's name as FormMorpheus. The title bar, Home and the About wordmark keep the lower-case "formmorpheus", as the family writes its wordmarks.
- About says who made it: by nodemode.ai.
- All 30 languages have every string, including the terminal and agents, Video Tools, the new frame rate and brush names and What's New. Nothing falls back to English. What's New says so.
- The installers name the publisher, NodeAgentc, Inc., and the file type "FormMorpheus Movie".
- Two Classic brush sets have names that read right in every language, where the old ones were also the words for other things (a theme, a font weight, the brush size markers): Markers is Pens and markers, Light is Glow. A set you renamed keeps your name.

### Fixed
- The Linux AppImage carries only GStreamer's core, base, good and gl plug-ins (LGPL), whatever else is installed on the computer that builds it.
- The Linux engine no longer carries GNU Readline, which it never used.
- The manual and the wiki said 17 blend modes; there are 26.

### Documents
- `SECURITY.md`: how to report a security problem privately, and what the app guards.
- `NOTICE.md` lists every third-party part the app carries, with its version and licence, including the Rust crates, the Python runtime and the Linux bundle's libraries.
- `docs/api-contract.json` is written from the engine itself, and CI fails when it is stale.
- CI opens the built app in a headless browser and fails if the window does not draw or the page reports an error.

## 0.23.0 · 2026-11-22

The iPad catches up, ffmpeg is one click away, and FormMorpheus uses its own names.

### New
- iPad: ProRes and transparent video come in. The iPad converts them with its own video tools: ProRes 4444 with transparency becomes HEVC with transparency, other video it cannot play becomes H.264. If a converted clip shows no transparency on this iPad, a notice says so.
- iPad: the movie library can live in iCloud Drive. Home's two places are On This iPad and iCloud Drive; a movie saved there opens on your other iPads once it has downloaded.
- iPad: runs from iPadOS 16.4 (it asked for iPadOS 26 before). Pencil squeeze, roll and the hover preview need iPadOS 17.5; before that the Pencil's double tap still works.
- Preferences, Video Tools: where ffmpeg was found and what it can make, and a button that downloads the family's ffmpeg build (LGPL, about 12 MB, from the formai-binaries releases on GitHub) into your data folder, checks every file and can remove it again. An ffmpeg already on your computer is used first.
- Export and Sound only say when ProRes, HEVC or MP3 need ffmpeg, and open Video Tools.
- New Movie: 25 fps (European video) joins the frame rates.
- The README and the manual say what comes over from another animation app: layered `.procreate` artwork with its layers, and a movie as the video, numbered PNG frames or GIF it exports.

### Changed
- Frame rates have FormMorpheus's own labels: 12 Frame by frame is now On twos, 15 Anime is Web and GIF, 24 Cinema is Film, 30 Television is Video, 50 PAL is Smooth (Europe), 60 NTSC is Smooth, 120 Mobile is Extra smooth. The Home size cards follow them. Movies keep their rate.
- Brush sets have FormMorpheus's own names and order. Brushes you chose, sets you renamed and your own order are kept; on disk, a set's folder takes the new name at the next save.
  - Animation: Sketch is Pencil, Chalk is Pastel, Outline is Line art, Monoline is Even line, Wiggle is Boiling line, Ink is Pens, Script is Lettering, Wash is Watercolor, Paint is Thick paint, Bristle is Rough brush, Airbrush is Spray, Sponge is Dabbing, Noise is Grain, Texture is Surfaces, Graphic is Stamps, Pattern is Motifs, Metro is Geometric, Environment is Scenery.
  - Classic: Sketching is Graphite, Charcoals is Charcoal, Drawing is Markers, Inking is Comic ink, Calligraphy is Nibs, Painting is Studio paint, Water is Wet media, Airbrushing is Mist, Spraypaints is Graffiti, Artistic is Mark making, Textures is Grit, Materials is Finishes, Vintage is Printmaking, Industrial is Metalwork, Abstract is Shapes, Luminance is Light, Elements is Atmosphere, Organic is Nature.
- The layered artwork reader's file is now `io/tiled-artwork-import.ts` (it was named after the other app), and the text lint catches other vendors' names in any case.
- New Movie's Screen size follows the way the screen is held.

### Fixed
- The export progress and the Close button no longer move while an export runs.
- The status bar no longer shifts when Draw and Paint opens.

## 0.22.0 · 2026-11-22

AI programs on your computer can work with FormMorpheus, and only as far as you allow.

### New
- A terminal panel beside the Stage and the Timeline: View, Terminal, or Ctrl+` (Cmd+` on a Mac). It runs a shell, and Claude Code, Codex, Cursor and Antigravity when they are installed on your computer. FormMorpheus does not install them or sign you in. Type a request in the line at the bottom and Claude Code opens with it. The panel can sit at the bottom or on the right and keeps its size.
- An MCP server, so an agent can read your library, create, rename, duplicate, delete and restore movies, and export or import. Desktop only.
- Agents ask first. Preferences, Agents has Outside agents: Ask (the default), Allowed or Blocked. Under Ask, a change waits for your yes in a box in the window. An export or an import always asks, whatever you chose.
- Preferences, Agents shows the MCP address and the `./formmorpheus mcp` command for clients that start their own server. `./formmorpheus agents install` sets up Claude Code, Codex, Cursor and Antigravity for you.
- A `formmorpheus` skill for agents, so they know how a movie is made and how to export it.

### Fixed
- The text in the status bar no longer shifts when a movie opens.
- The first-run tour moves its highlight without shifting the page.

## 0.21.0 · 2026-11-22

FormMorpheus looks like the rest of the Form family, in its own violet.

### New
- A violet accent, FormMorpheus's own. An accent you picked yourself is kept; only the old default changes.
- AMOLED Black joins the themes, 29 in all.
- Home opens with a side column: the app's name, Movies, Recent, Start, Exports and Recently Deleted with their counts, the ways to start something new, and Preferences and Help at the foot. The poster wall is still there: Preferences, General, Theater layout, Gallery.

### Improved
- Colours, corner sizes and text sizes are the family's across the whole interface, so every theme recolours every part of it. Before, about 240 colours were fixed and ignored the theme.
- Lists in menus and dropdowns update in place when their contents change, with nothing redrawn around them.

### Changed
- Text is one pixel smaller where it was one pixel larger than the family's, and muted text is a little darker.
- The Italic button shows its "I" in the interface font.

### Fixed
- Chips in dialogs draw their border in the border colour. Before, three colour names they used did not exist.

## 0.20.0 · 2026-11-22

Only the FormMorpheus window can talk to its engine, and a release build carries nothing it does not need.

### Improved
- Your library is the window's alone: the engine answers only requests that carry a key it made for this launch and gave to its own window. Before, another program on the same computer could ask the engine for your movies.
- The engine listens on this computer only, always. The setting that could open it to the network is gone.
- The page the window shows can load code, pictures and sound only from the app itself.
- macOS: the installer asks for macOS 13 or later, which the app has needed since 0.17. Before, it installed on macOS 11 and 12 and then could not start.

### Changed
- From source, the page opens in one browser tab at a time. A second tab says that FormMorpheus is already open.
- `FORMMORPHEUS_HOST` is no longer read.

### Fixed
- Linux: a message about the engine shows web addresses as they are. Before, parts of them came out as digits.

### Under the hood
- Release builds have no web inspector and no source maps.
- The desktop window's permissions are granted to the engine's own address only.
- Two background clean-up jobs write their errors to the engine's log.
- `CLAUDE.md` and the wiki list every configuration variable.

## 0.19.0 · 2026-11-22

FormMorpheus starts and closes dependably on every system: when something goes wrong at the start it says what, and nothing is left running after you close it.

### New
- When the app cannot start, a message says why: the engine program is missing, it could not be started, it stopped, or another copy already has your movies open. The message shows the engine's last lines and where its log is. Before, the app closed without a word.
- When the engine stops while you work, the app tells you and closes, in place of a window that no longer answers.
- The engine keeps a log in the app's data folder, in `Logs/formmorpheus-engine.log`.

### Improved
- Your theme, language and preferences are kept from one launch to the next on every system.
- A window in a light theme opens in that theme's colour from its first frame.
- Linux: the window appears whole when the splash closes, as it does on macOS.

### Fixed
- Windows: closing the app, or ending it in Task Manager, also ends its engine. Before, the engine could stay behind.
- Windows: no console window opens beside the app.
- If the app crashed and left its engine running, the next start replaces it. Before, two engines could run.
- Opening the engine program by itself opens FormMorpheus.

### Changed
- Windows: a portable copy keeps everything in `FormmorpheusData` beside the app.

### Under the hood
- For the people who build it: the Windows launcher `formmorpheus.bat` has the same commands as `./formmorpheus`, both have `install-desktop`, and `build_app` and `build_app.bat` take `--config`. The Windows engine is built as a folder; set `FORMMORPHEUS_ENGINE_WINDOWED=0` to build it with a console. `setup/desktop_build` is removed; `./build_app` is the one build.

## 0.18.4 · 2026-11-22

A small release that makes the first public build dependable: Help has no dead links, a Mac finds ffmpeg, and every build uses the same packages.

### Fixed
- Help: every button in the Help Center opens something. Manual and Send an idea open inside the app, and "FormMorpheus on the web" opens `https://formai.studio/formmorpheus/` in your browser. Before, five buttons and three Help menu items pointed at web pages that did not load.
- macOS: FormMorpheus opened from Finder or the Dock finds an ffmpeg installed with Homebrew or MacPorts, so ProRes, HEVC and MP3 export are offered. Before, they were offered only when the app was started from a terminal.
- macOS: the last lines of a build name the app that was built.

### Changed
- Help menu: "Handbook on the Web", "Community" and "Video Tutorials" are replaced by one item, "FormMorpheus on the Web". The handbook is the Manual, which is inside the app and works offline.

### Under the hood
- Every build installs exactly the packages recorded in the repository: the interface from its lock file, the engine from a list that pins every package, and Rust 1.97.0.
- A Windows build signs its files one way only.

## 0.18.3 · 2026-11-22

A small release that prepares the first builds for macOS, Windows and Linux.

### Fixed
- Windows: Pen Link's page for the tablet is part of the app. Before, a Windows build left it out and the tablet got an empty page.

### Under the hood
- The interface's Tauri packages are the same version line as the desktop shell, which the build requires.
- The installer prefers Python 3.12, the version the engine is built and checked with.
