# Manual: menus and keyboard shortcuts

The menus as FormMorpheus v0.88.0 builds them (`frontend/src/app/app.ts` and the features in `frontend/src/app/features/`), with each command's key. Ctrl is Cmd on macOS. Every command is also in command search (Ctrl+K). Edit, **Keyboard Shortcuts...** lets you change a key.

## File

New Movie... (Ctrl+N) · New from Starter Scene... · New Flipbook... · Open... (Ctrl+O) · Open Movie File... (Shift+Ctrl+O) · Open Recent · Save (Ctrl+S) · Duplicate as... (Shift+Ctrl+S) · Export... (Ctrl+E) · Share Movie File · Share Movie File with History · **Round Trips** (Current frame as formvis document..., Movie as formvfx composition..., Character as SVG for Vector App..., Import formvis document..., Import formvfx composition...) · Import... (Ctrl+I) · Close Movie (Ctrl+W) · HTML Page... · Symbols from File... · Symbol as File... · SVG as Vector Drawing... · Drawing as SVG...

## Edit

Undo (Ctrl+Z) · Redo (Shift+Ctrl+Z or Ctrl+Y) · Cut (Ctrl+X) · Copy current frame (Ctrl+C) · Paste (Ctrl+V) · Duplicate (Ctrl+D) · Duplicate After (Alt+Ctrl+D) · Delete Content (Delete or Backspace) · Select All (Ctrl+A) · Deselect (Escape) · Freehand Selection (v1.2.0, also on the empty Stage's right-click menu) · Restore Last Recovery Point · Recovery Points... · Recover Lost Movies... · Keyboard Shortcuts... · Pen Link... (where the platform has it) · Preferences... (Ctrl+,)

## Movie

Movie Settings... (Ctrl+J) · Fit Duration to Content · Play or Pause (Space) · Previous Frame (Left or ,) · Next Frame (Right or .) · Go to Start (Home) · Go to End (End) · Set Loop Start at Playhead (Alt+I) · Set Loop End at Playhead (Alt+O) · Clear Loop Range · Spread Tracks by Depth · Flatten Depth · **Scene Effects** · **Camera Moves** · Save as Scene... · Board: Add Panel, Import Pictures, Board Sound, Remove Board Sound, Make Scenes, Play Animatic, Contact Sheet · **Scenes** (New Scene at Playhead, Previous Scene, Next Scene, Go to Scene Start, Rename Scene, Focus on Scene, Duplicate Scene and the rest)

## Content

- **Add**: Drawing · Flipbook · Flipbook at frame rate · Text · the shapes · Layer (Shift+Ctrl+T) · Add Starter Scene to This Movie... · Photo... · Video... · Audio... · File... · Record sound... · AI Voice... · Subtitles...
- Split at Playhead (Ctrl+B) · Fill Duration (Alt+Ctrl+F) · Push Content One Frame Earlier (Shift+Ctrl+,) · Push Content One Frame Later (Shift+Ctrl+.) · Flip Content Order
- **Size on Stage**: Fit to Stage and the other sizes, and Default on import
- **Speed**: Reverse Clip · Freeze Frame at Playhead · Reset Speed and Direction
- **Keyframe tools**: Reverse Keyframes · Loop: Repeat · Loop: Additive · Loop: Back and Forth · Loop Options · Write Loop as Keys · Remove Loop · Turn Along Motion Path · Thin Keys
- Group (Ctrl+G) · Ungroup (Shift+Ctrl+G) · Make Character... · Save to Characters · Use as Mouth Chart... · Character Builder... · Edit in Character Builder... · **Actions** (Apply Action..., Swap Action..., Clear Action, Save Action..., Delete Action..., Export Action..., Import Action...)
- Add Prop... · **Character View** · **Walk** · Vector Drawing · Draw on Vector Drawing · New Blank Drawing · Copy Drawing to Playhead · **Auto Drawing** (v1.2.0: Auto Drawing Off, on Empty Frames, on Empty and Held Frames) · Convert to Symbol... (F8) · Edit Symbol in Place · Break Apart (Shift+Ctrl+B) · **Symbol Play** (Loop, Play Once, Single Frame) · frame labels · Delete Unused Symbols

## View

Theater (Shift+Ctrl+H) · Compose (Ctrl+1) · Perform (Ctrl+2) · Keyframe (Ctrl+3) · Multi-select (Shift+M) · Zoom Timeline In (Ctrl+=) · Zoom Timeline Out (Ctrl+-) · the across and up-and-down zooms · Fit Timeline (Ctrl+0) · Zoom Timeline to Selection (Z) · Zoom Timeline to Loop Range (Shift+Z) · Track Headers · Collapse All Tracks · Expand All Tracks · Lock or Unlock Track · Snap Timeline (Alt+S) · Snap to Seconds · Ruler Drag Scales Time · Preview Sounds before Import · Add Marker at Playhead (M) · Previous Marker (Alt+,) · Next Marker (Alt+.) · Add Markers on Beats · Delete Markers · Stage Options... (Shift+Ctrl+J) · **Stage** (Zoom Stage In Alt+Ctrl+=, Zoom Stage Out Alt+Ctrl+-, Fit Stage Alt+Ctrl+0, Stage at 100% Shift+Alt+Ctrl+0, Rotate Stage Left Alt+Ctrl+Left, Rotate Stage Right Alt+Ctrl+Right, Reset Stage Rotation, Background Color..., Timecode) · Stage Full Screen (Shift+Ctrl+F) · **Interface Size** (Zoom In, Zoom Out, Actual Size) · Search Commands... (Ctrl+K) · Hide Menu Bar · Hide Status Bar · Use the Desktop's Titlebar (Linux) · **Interface** (Dream Alt+Ctrl+1, Frames Alt+Ctrl+2, Board Alt+Ctrl+3)

## Window

Graph Editor (Alt+Ctrl+G) · Media Bin (Alt+Ctrl+B) · Characters · Build Panel. On a computer: Terminal (Ctrl+\`) · Assistant · New Terminal · Claude Code (Shift+Ctrl+\`) · **Install Agent Program** (Install Claude Code, Codex, OpenCode, Grok Build, Cursor, Antigravity, Ollama). On Android: Terminal · Assistant · Termux Agents · Ollama.

## Help

Help Center... · FormMorpheus Manual (F1) · Tutorials... · Send an Idea... · FormMorpheus on the Web · What's New... · Take the Tour · Reset Examples... · About FormMorpheus

## Shortcuts outside the menus

| Where | Action | Keys |
|---|---|---|
| Everywhere | Open the menus | F10 or Alt |
| Everywhere | Stage, Vector and Raster Studio | Alt+Shift+1, Alt+Shift+2, Alt+Shift+3 |
| Timeline | Timeline tabs Channels, Sequencer, Graph, Schematic | Alt+1, Alt+2, Alt+3, Alt+4 |
| Timeline | Move the picked block a frame, or a track | Shift+Ctrl+arrows (Timeline focused) |
| Timeline | Say the Playhead time | Alt+T |
| Frame grid | Insert Frame, Remove Frame | F5, Shift+F5 |
| Frame grid | Insert Keyframe, Remove Keyframe, Blank Keyframe | F6, Shift+F6, F7 |
| Frame by frame | New Frame, Duplicate Frame | Alt+F7, Alt+F6 |
| Stage | Scale keeping proportions | Shift-drag a corner |
| Stage | Skew | Ctrl-drag a side node |
| Vector drawing | Tools | B, E, G, V, W, A, K, S, O, I, P, U, D, N, M, J, C, Y, R, X, = and - (see [[Manual-Drawing]]) |
| Vector drawing | Animate Points, Snap, swap colors | Shift+K, ;, Shift+X |
| Draw and Paint | Paint, Smudge, Erase, Layers | B, S, E, L |
| Draw and Paint | Brush size, fit, reset rotation | `[` and `]`, 0, R |
| Draw and Paint | Eyedropper loupe | hold Alt, or touch and hold |
| Draw and Paint | Nudge the Transform | arrows, Shift+arrows for 10 pixels |
| Touch | Undo, Redo | two-finger tap, three-finger tap |

Delete acts on what is picked in the view you see (v1.2.0): keys in the Graph, Channels and the Sequencer, panels on the Board, a saved item in the Library, one part inside a group, else the picked blocks. Cut and Copy do the same for keys and for parts, and Paste puts down what was copied last, keys or blocks; the Edit menu then reads Cut Keys, Copy Keys and Paste Keys (v1.5.0). On the Board they do nothing, and Duplicate copies the picked panels.

## Keyboard and screen readers

Tab and Shift+Tab move through the controls with a focus ring; Escape closes a menu, popover or dialog and returns focus. Since v1.2.0 the arrows, Enter, Escape and first letters work in right-click menus too. The Timeline is one labelled region, "Tracks", and each block move is spoken. Icon-only buttons are named after their tooltip. Reduced motion in the system stops the reveals and transitions.

Related: [[User-Manual]] · [[Manual-Preferences]]
