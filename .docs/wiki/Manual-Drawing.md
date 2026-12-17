# Manual: drawing

FormMorpheus draws in three ways: **Vector drawings** (strokes, fills and paths that stay editable), **Drawings** in Draw and Paint (pixels, with brushes and layers) and **Flipbooks** (frame-by-frame pixel animation in one block). **Symbols** reuse a piece of animation. The long form is "Vector drawings", "Symbols", "Draw and Paint" and "Flipbooks and onion skins" in `docs/MANUAL.md`.

## Vector drawings

Add one with Content, **Vector Drawing**, or the Brush in the Frames tools column. Double-click it, or Content, **Draw on Vector Drawing**, to open it: a tools column at the far left and a control bar across the top. **Done** (or Escape) closes it. Since v0.87.1, Done with nothing drawn removes the empty drawing and the layer made for it.

| Tool | Key | What it does |
|---|---|---|
| Vector Brush | B | A pressure stroke; Preset (Ink, Brush, Pencil, Marker), Taper, Steadying (Smooth, Rope, Off), Behind, Auto Close, Auto Fill |
| Eraser | E | Cut Everything, Cut Lines, Cut Fills, Cut Picked or Whole Lines |
| Close Gap | G | An invisible line that lets Fill close an opening |
| Select Strokes | V | Pick strokes, fills and paths (box or lasso), transform box with scale, turn and Ctrl-drag skew, Flip H, Flip V, Smooth Lines, Thicker, Thinner |
| Line Width | W | Widen or narrow a brush line where you drag |
| Edit Points | A | Bend a stroke by its points |
| Fill | K | Fill the closed area under the click; Shift-lasso fills every area it reaches; Fill gaps closes small openings |
| Rectangle, Ellipse | S, O | Shapes as editable paths; Polygon, Star and Line (\\) too |
| Eyedropper | I | Take a line's, fill's or path's colors |
| Pen, Curvature | P, U | Draw paths point by point |
| Direct Selection | D | Move path points and handles; Falloff pulls the neighbours |
| Add Point, Delete Point, Convert Point | =, -, X | Edit a path's points |
| Pencil, Smooth, Join | N, M, J | Freehand paths, refit them, join two ends |
| Scissors, Knife, Path Eraser | C, Y, R | Cut paths |

The **Fill** and **Stroke** swatches sit under the tools (Shift+X swaps them). The bar's sections are **Shapes** (Add, Subtract, Intersect, Exclude), **Arrange** (align, distribute, turn, Round Corners, Grow, Shrink, Reverse Path), **Stroke** (ends, corners, dashes, line position, plain or gradient fill), **Drawings** and **In-between**. **Snap** (the magnet, or ;) pulls to points, line ends and the frame. The tools column can be dragged off by its grip and docked again.

Fixed in v0.87.1: a Fill (K) inside shapes drawn with the Line tool now reaches every corner (issue #99), and with Large gaps a thin area between two lines fills.

**Drawings in time.** A vector block holds a sequence of drawings: **New Blank Drawing** (F7) and **Copy Drawing to Playhead** (F6). Hold, Reverse, Onion skin (up to 5 before and after), **Light Table**, Flip (hold Q) and **In-between** (1 to 5 drawings, Even or eased) are in the bar.

**Point animation.** Turn on **Animate Points** (Shift+K) and change a path at another frame: the path gets point keys and moves point by point. The keys show on a Points row in the Timeline.

**Object layers.** The Objects panel groups, drags, folds and hides a drawing's strokes, fills and paths. See [[Manual-Screen-and-Panels]].

**The shape bar on the Stage.** With one Vector drawing picked (no need to open it, since v0.87.1), Add, Subtract, Clip, Merge, Blend and Weld act on all its shapes at the Playhead, and Split opens Edit Points. Several separate drawings picked together leave these grey: they would have to be merged into one drawing first.

**SVG.** File, **SVG as Vector Drawing...** brings an SVG in as strokes and fills; File, **Drawing as SVG...** saves the drawing at the Playhead.

## Draw and Paint

Add a **Drawing** and double-click it (or use the Edit pill on the Timeline) to enter the full-area canvas. Enter or Escape finishes.

- **Brushes.** Several hundred brushes in sets, plus Recent and your imported libraries. **Paint** (B), **Smudge** (S) and **Erase** (E); click the active tool again for the brush panel. Size and opacity sliders, `[` and `]` for size, four remembered values per slider.
- **Layers** (L): blend mode and opacity, clipping, alpha lock, rename, duplicate, merge down, clear, delete, groups and masks.
- **Color**: disc, squares, harmony, value sliders and palettes. Drag the swatch onto the canvas to fill; keep dragging sideways for the threshold. Hold Alt (or touch and hold) for the eyedropper loupe.
- The bottom capsule switches **Paint**, **Select** (Automatic, Freehand, Rectangle, Ellipse), **Transform** (Freeform, Uniform, Distort, Warp with a 4 x 4 to 8 x 8 mesh) and **Filters** (Hue, Saturation, Brightness, Gaussian Blur, Sharpen, Noise, Lens Blur).
- Wheel pans, Ctrl+wheel zooms, Space drags, 0 fits, R resets the rotation. Two fingers pan, zoom and turn together.
- Brush files: drop one on the brush library, or use its import button, to preview and pick what to import.

## Flipbooks and onion skins

A Flipbook is frame-by-frame animation inside one block, with one or more tracks of frames. Open it to draw; the frame strip floats over the canvas with **Add frame** and **Add track**. A frame can hold for several movie frames. Onion skin settings are on the Onions tab of the Draw and Paint settings. Right-click a row for row masks. **Mini preview** loops the Flipbook in a small window. Content has **Convert to Flipbook** and back.

## Symbols

- **Convert to Symbol...** (F8) makes the picked blocks a symbol: **Graphic** (follows the movie's time; Loop, Play Once or Single Frame), **Movie Clip** (runs its own frames) or **Button** (Up, Over, Down and Hit frames; offered when Preferences, General, Symbols, Button symbols is on).
- **Edit Symbol in Place** opens an instance; what you change appears in every instance. **Break Apart** (Shift+Ctrl+B) turns an instance into a plain group.
- The Library lists symbols with a picture; drag one onto the Stage to place it.
- File, **Symbol as File...** saves a `.fmsym`; File, **Symbols from File...** brings symbols into another movie.

## Sketching on the Board

In the Board interface each panel has a sketch pad: pen color and size, Undo Stroke, Clear Sketch and an Eraser. Double-click a panel for its drawing layout, with the pen, eraser and camera in a vertical strip beside the sketch (v0.88.0). The camera tool draws Pan, Zoom In, Zoom Out, Truck, Shake and Frame directions.

Related: [[User-Manual]] · [[Manual-Animating]] · [[Paint-Core]]
