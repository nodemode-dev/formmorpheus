# Manual: the screen and the panels

FormMorpheus is a Stage over a Timeline. This page names every part of the window and the panels around them, as of v0.88.0. The long form is "The screen", "Interfaces: Dream and Frames" and "Board" in `docs/MANUAL.md`.

## The window

- **Title bar and menus.** File, Edit, Movie, Content, View, Window and Help (listed in full on [[Manual-Menus-and-Shortcuts]]). On macOS they are in the menu bar at the top of the screen. On Windows and Linux FormMorpheus draws its own title bar with the menus, the movie's name and the window buttons; on Linux, View, **Use the Desktop's Titlebar** keeps the desktop's own title bar with the menus in a row under it.
- **Interface switch** at the right of the title bar: Dream, Frames and Board (also View, Interface, or Ctrl+Alt+1, 2 and 3). Each movie remembers the one it was last open in.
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

A column beside the Stage, shown with View, **Build Panel**, only while a movie is open. Seven tabs in two rows: **Characters**, **Actions**, **Scenes**, **Props**, **Effects**, **Create** and **Camera**. The arrow keys move between tabs. It starts closed on a window narrower than 1100 px. In Frames, the person button at the foot of the tools column opens it between the tools and the Stage.

## The Layers panel

It heads the right column and lists the movie's layers, top layer first.

- Each row has its **Timeline box** (tick it to keep the layer's channels in the Timeline), the kind of content, the name and color, the **eye** and the **lock**.
- Click a layer to make it active; its block at the Playhead is picked too. Ctrl-click adds a layer to the pick, Shift-click picks the run from the active layer. Since v0.87.1 the picked layers' blocks are picked on the Stage together, so Group and Duplicate act on all of them, and on a Mac a Ctrl-click picks instead of opening the menu.
- F2 or a double-click renames. Drag a row to reorder, or into a group or folder.
- **Folders** keep layers together; their eye, lock and Timeline box act on every layer inside. Right-click a folder for Opacity, Color Filter, **Duplicate Folder**, Ungroup Folder and Delete Folder and Its Layers. Since v0.89.0 the menu also has **Folder Color** (eight colors or No Color) and **Fold Folder** / **Unfold Folder**, and a folder has its own tinted row in Channels and the Sequencer too, with its layers banded in its color; folding it in one list folds it in all three.
- Right-click a layer for Select All Keys on Layer, Paste Keys, Rename, Duplicate, Layer Color, the Timeline menu, Save Clip, New Layer, New Frame-by-Frame Layer, **Group** and **Ungroup** (the Ctrl+G commands), Clipping Mask and Delete Layer.
- The arrow at the panel's top (**Collapse Layers**, **Expand Layers**) folds it to its header in Frames, and the space goes to Properties (v0.88.0).

## Properties

The picked block's name, place, scale, Scale X % and Scale Y %, Skew X and Skew Y, turn and opacity at the Playhead, its start and length. The small diamond after each value adds or removes a key at the Playhead. Drag a number's label to change it (Shift for bigger steps). With nothing picked, it shows the movie's size, frame rate and length. In Frames the arrow at its top (**Collapse Properties**, **Expand Properties**) folds it.

## Objects

Objects lists what is on one layer in time order, and, for a picked Vector drawing, its **object layers** and groups with every stroke, fill and path at the Playhead under the layer it is on. What was drawn before any layer was added sits on the **Base layer** at the bottom. As of v0.88.0:

- **The bar** stays in view at the top while you scroll: **Layer** (New Object Layer) and **Delete** (Delete Picked Objects). Group and Group Picked left the bar in v0.90.1: a new layer and drag and drop do the same.
- **Picking.** Click a layer, group, the base layer, or a stroke, fill or path; Ctrl or Shift adds more.
- **Group Object Layers** on a layer row's right-click menu makes one group of everything picked: picked layers and groups move in, and the base layer's items and the picked strokes, fills and paths go onto new layers inside it. **New Object Group** there makes an empty group.
- **Delete** removes the picked layers and groups, or else the picked strokes, fills and paths.
- **Drag and drop** with a mouse, a pen or a finger: a layer or group drops into a group (the middle of its row) or above or below another; strokes, fills and paths drop onto any layer, onto the base layer, or into a group, where they get a new layer. Dragging a picked row carries everything picked.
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
