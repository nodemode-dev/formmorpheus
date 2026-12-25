# Manual: the screen and the panels

FormMorpheus is a Stage over a Timeline. This page names every part of the window and the panels around them, as of v0.88.0. The long form is "The screen", "Interfaces: Dream and Frames" and "Board" in `docs/MANUAL.md`.

## The window

- **Title bar and menus.** File, Edit, Movie, Content, View, Window and Help (listed in full on [[Manual-Menus-and-Shortcuts]]). On macOS they are in the menu bar at the top of the screen. On Windows and Linux FormMorpheus draws its own title bar with the menus, the movie's name and the window buttons; on Linux, View, **Use the Desktop's Titlebar** keeps the desktop's own title bar with the menus in a row under it.
- **Interface switch** at the right of the title bar: Dream, Frames and Board (also View, Interface, or Ctrl+Alt+1, 2 and 3). Each movie remembers the one it was last open in.
- **Studio switch** beside it (v1.0.5): **Stage**, **Vector** and **Raster** over the same Timeline and panels (also View, Studio, or Alt+Shift+1, 2 and 3). Vector opens the picked Vector drawing, Raster the picked Drawing or Flipbook, and each goes on to the next one you pick. On a window under 1240 px it is in the View menu only.
- **Stage.** The movie frame, with a dimmed backstage around it, drawn as it will export. The zoom pill in its corner has Full Screen, zoom out, the percentage, zoom in and Fit Stage.
- **Timeline.** Tracks (layers) of content blocks, the Playhead, the play controls, **Preview**, Movie settings, Multi-select, Camera mode, the Compose, Perform and Keyframe switch and the round **Create** button.
- **Scene strip.** Scene cards above the Timeline (see [[Manual-Animating]]).
- **Status bar.** The engine state, running jobs and short notices.
- **Command search.** Ctrl+K lists every command; type a few letters and press Enter.
- Drag the line between the Stage and the Timeline to share the room; the place is kept.

## Theater (Home)

Theater is the Home screen. The Theater button at the start of the Timeline bar ("Theater: back to your movies", Shift+Ctrl+H) saves the open movie to the library and goes there. It has **Start** (New movie, New flipbook, Open and a short guide), **Recent**, **Movies** (the library, as thumbnails or a list, with filter and sort; rename, duplicate and delete on each), **Exports**, and **Recently Deleted**, where deleted movies, characters, scenes and exports wait 30 days.

## The three interfaces

- **Dream** is for building and staging: the Build panel on the left, the Stage, and on the right the Layers panel over Properties, Objects and the Library. The Timeline opens on its **Sequencer** tab. Since v0.88.0 the vertical tools column shows in Dream too, as it does in Frames.
- **Frames** is for animating and frame-by-frame work: a tools column down the left of the Stage (Selection, the shape tools, Pen, Brush, Text, and Build at its foot), the Layers panel, Properties and the Library on the right, and the Timeline on its **Channels** tab, the frame grid.
- **Board** is for planning: story panels with a sketch, a note, dialogue and a length, a board timeline, Play Animatic, Make Scenes and Contact Sheet. In its drawing layout (double-click a panel) the pen, eraser and camera now stand in a vertical strip beside the sketch (v0.88.0).

## The Build panel

A column beside the Stage, shown and hidden with the person button in the title bar (v0.98.1: in Dream, in Frames and with the Vector Studio open) or with View, **Build Panel**, only while a movie is open. Seven tabs in two rows: **Characters**, **Actions**, **Scenes**, **Props**, **Effects**, **Create** and **Camera**. The arrow keys move between tabs. It starts closed on a window narrower than 1100 px. In Frames, the person button at the foot of the tools column opens it between the tools and the Stage.

## The Layers panel

It heads the right column and lists the movie's layers, top layer first.

- Each row has its **Timeline box** (tick it to keep the layer's channels in the Timeline), the kind of content, the name and color, the **eye** and the **lock**.
- Click a layer to make it active; its block at the Playhead is picked too. Ctrl-click adds a layer to the pick, Shift-click picks the run from the active layer. Since v0.87.1 the picked layers' blocks are picked on the Stage together, so Group and Duplicate act on all of them, and on a Mac a Ctrl-click picks instead of opening the menu.
- The plus button opens the Add new list: Drawing, Vector Drawing, Flipbook, Text or an empty New Layer (v1.1.0). **Vector Drawing** is the way to draw frame by frame: it runs from the Playhead to the end of the movie and opens in the Vector Studio. Since v1.2.0 the panel has no New Frame-by-Frame Layer button, which did the same.
- F2 or a double-click renames. Drag a row to reorder, or into a group or folder.
- **Folders** keep layers together; their eye, lock and Timeline box act on every layer inside. Right-click a folder for Opacity, Color Filter, **Duplicate Folder**, Ungroup Folder and Delete Folder and Its Layers. Since v0.89.0 the menu also has **Folder Color** (eight colors or No Color) and **Fold Folder** / **Unfold Folder**, and a folder has its own tinted row in Channels and the Sequencer too, with its layers banded in its color; folding it in one list folds it in all three.
- Right-click a layer, here or on its name in Channels, for **Paste** (the copied blocks, on this layer at the Playhead), Select All Keys on Layer, Copy Keys and Paste Keys (inside a group too since v1.5.0), Rename, Duplicate, Clipping Mask, Layer Color, the Timeline and Folder menus, New Layer, Delete Layer, **Group** and **Ungroup** (the Ctrl+G commands). The options of its picked block at the Playhead are in the **Content** submenu, which carries the block's name (v1.2.0). With several layers picked, a right-click on one keeps the pick, and Delete Layer and the bin button take them all. Inside a group (v1.0.5), Group takes only the picked layers and makes a group in the group, moved and keyed on its own.
- The arrow at the panel's top (**Collapse Layers**, **Expand Layers**) folds it to its header in Frames, and the space goes to Properties (v0.88.0).

## Properties

The picked block's name, place, scale, Scale X % and Scale Y %, Skew X and Skew Y, turn and opacity at the Playhead, its start and length. The small diamond after each value adds or removes a key at the Playhead. Drag a number's label to change it (Shift for bigger steps). With nothing picked, it shows the movie's size, frame rate and length. In Frames the arrow at its top (**Collapse Properties**, **Expand Properties**) folds it.

## Objects

Objects lists what is on one layer in time order. As of v0.94.0 a Vector drawing's layers, groups, masks and objects are not listed here: they have one panel, the Vector Studio's **Objects** panel from the shared vector library (the one FormPath has). With a Vector drawing picked, Objects shows **Edit Objects in the Vector Studio**, which opens the drawing at that panel; double-clicking the drawing's row does the same.

- In the Studio's Objects panel: drag rows to restack or nest them, use the eye and lock (a locked group locks what is in it), and right-click for the object menu (Group, Ungroup, Arrange, Make and Release Clipping Mask, compound paths and, since v1.2.0, Delete).
- The same object menu opens on a right-click on the Studio's canvas, and its keys work there: Ctrl+G, Shift+Ctrl+G, Ctrl+7, Alt+Ctrl+7, Ctrl+8, Ctrl+] and Ctrl+[.
- A double-click on a Vector drawing on the Stage opens it in the Studio at once, also when it sits inside a group.
- Clipping masks work as in Rive (v0.95.0): Ctrl+7 and the clipping mask button at the panel's foot both make the bottom object clip the ones above it, which show between its fill and its stroke. It keeps its paint, so Release gives every object back as it was. A click picks what you see (v0.99.1): anywhere on the mask's line picks the mask, and the art inside it is picked only where it shows.
- Hiding or locking the layer of an open drawing, in a group or not, keeps the Studio open (v1.0.5): a note over the Stage names the layer and has **Show Layer** or **Unlock Layer**. A drawing on a hidden or locked layer opens the same way. With the Playhead outside the open drawing's block, the drawing leaves the Stage and the note has **Go to Drawing** (v1.1.3). Where Auto Drawing can add a drawing you can draw at once instead (v1.2.0, see [[Manual-Drawing]]). The layers above the open drawing stay above it.
- Canvas Only and the other workspaces leave the Studio's drawing panels open or closed as you left them (v0.95.0).
- **Fold.** Each layer and group has an arrow (**Collapse**, **Expand**).
- **Double-click** a layer or group to pick everything in it on the Stage. On a layer of the frame grid, a double-click picks all its blocks.
- **The base layer** has its own Eye and Lock (**Hide Base Layer**, **Show Base Layer**, **Lock Base Layer**, **Unlock Base Layer**), obeyed by the Stage, the editor and SVG export. Its Mask shows but stays off: "The base layer is at the bottom, so there is nothing under it to clip to".
- The drawing's own name now sits in the header instead of a repeated "1-10 Frames" row.
- Each other layer and group keeps its eye, lock and **Clipping Mask**, and its right-click menu: Rename, Clipping Mask, Hide, Lock, Move Up and Down, Move Out of Group, Ungroup, **Move Picked Objects Here** and Delete.

## The Library

What the movie holds: saved actions, drawings and clips, symbols, drawings and Flipbooks, groups and characters, and the pictures, video, sound and fonts with how often each is used. **Save Action**, **Save Drawing** and **Save Clip** keep items; double-click one to place it at the Playhead. Drag any row onto the frame grid or the Layers panel.

## Sizing the panels (v0.88.0)

- The right column in Frames and the Build panel widen and narrow from their inner edge ("Resize this panel (double-click resets)"). The width is kept. Since v0.90.1 neither can take the Stage below 320 px.
- The **Layers and Properties** button in the title bar, beside Board, hides and shows the right column in Dream and, since v0.90.1, in Frames; each layout keeps its own choice.
- The app hides native scrollbars, so thin **drag bars** stand in for them on the Timeline (across and down), the frame grid, the Layers panel and each pane of the right column. A pen or finger can drag them or tap beside them to page.
- A pen slide on the Timeline's ruler scales time. A thin strip at the Timeline's right edge changes the track height when dragged up or down ("Drag up or down to change the track height"); double-click it for the standard height.

Not checked yet: the v0.88.0 panel changes were verified with the type checker, the unit tests and a window check, but not by hand on a pen or touch device. See [[Troubleshooting]].

Related: [[User-Manual]] · [[Manual-Animating]] · [[Manual-Drawing]]
