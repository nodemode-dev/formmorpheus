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
| Magnet | T | Drag every path and brush-line point inside the circle, fully at the centre and not at all at the edge; Radius in the bar, [ and ] or Alt-drag to resize |
| Fill | K | Fill the closed area under the click; Shift-lasso fills every area it reaches; Fill gaps closes small openings |
| Rectangle, Ellipse | S, O | Shapes as editable paths; Polygon, Star and Line (\\) too |
| Eyedropper | I | Take a line's, fill's or path's colors |
| Pen, Curvature | P, U | Draw paths point by point |
| Direct Selection | D | Move path points and handles, move a straight segment or bend a curved one through the pointer; Falloff pulls the neighbours |
| Add Point, Delete Point, Convert Point | =, -, X | Edit a path's points |
| Pencil, Smooth, Join | N, M, J | Freehand paths, refit them, join two ends |
| Scissors, Knife, Path Eraser | C, Y, R | Cut paths |

The **Fill** and **Stroke** swatches sit under the tools (Shift+X swaps them). The bar across the top holds the tool's own controls and Done; when they do not fit it scrolls sideways, with nothing in a More menu (v0.89.0). **Snap** (the magnet, or ;) pulls to points, line ends and the frame. The tools column can be dragged off by its grip and docked again.

**The drawing panels (v0.89.0)** dock on the right of the Stage, each folding on its head: **Palette**, **Style**, **Stroke** (ends, corners, dashes, line position, plain or gradient fill), **Shapes** (Add, Subtract, Intersect, Exclude, To Path), **Arrange** (align, distribute, turn, Round Corners, Grow, Shrink, Reverse Path), **Drawings**, **Onion Skin and In-betweens** and **Objects** (layers and groups with eye and lock). Drag the column's left edge to size it; the panels button beside Done shows or hides it.

**Palette styles (v0.89.0).** Each Vector block has numbered styles. Click a swatch to paint new lines and fills with it; the picked items take it too. Change the style's color, opacity or kind in the Style panel and everything that uses it repaints, in every drawing of the block, in one step. Style 0 (None) draws nothing. The swatch menu: Paint Lines With This, Paint Fills With This, Rename Style..., Duplicate Style, Select All Using This Style, Key Color at Playhead and Delete Style... (keep the color, become None, or move to another style). **Plain Lines** and **Plain Fills** go back to the plain colors. A keyed style color animates on the block's **Palette** lane.

**Style kinds (v0.89.0)** are tiles in the Style panel:

| Group | Kinds |
|---|---|
| Color | a plain color |
| Generated fills | Linear gradient, Radial gradient, Checker, Stripes, Dots, Noise |
| Vector brushes | Tapered, Rough, Dashed, Zigzag, Wavy, Calligraphic |
| Custom styles | Dots along, Stars, Sparkles, Hearts, Leaves, Diamonds, Flowers, Drops, Drawing stamp |

A **Drawing stamp** copies the shapes of a Vector drawing (**Take Shapes From a Drawing...**). The copy does not follow that drawing; **Refresh From Drawing** copies it again as it is now, in one Undo step. Styles look the same on the Stage, in PNG and video and in SVG.

**Gradient points (v0.89.0).** A stop bar in the Style panel (and in the Stroke panel for a path's own gradient): click to add a stop, drag to move, drag off or Delete to remove (two stay). On the Stage, with Select Strokes or Fill, a linear gradient shows its two ends and a radial one its centre, radius and focus. Where an end meets a transform box handle it shows a little inside the box, with a dot at its true place, so both can be picked.

**The color picker (v0.89.0).** Every color swatch opens the app's own picker: **Wheel**, **Field** (a square and a strip along H, S, B, R, G, B, L, a or b) and **Sliders** (HSB, RGB, Lab, Gray), alpha, Hex, an eyedropper, **Recent colors** and **Saved colors**. Escape puts back the color it opened with. On Linux it replaces the desktop's color dialog.

Fixed in v0.87.1: a Fill (K) inside shapes drawn with the Line tool now reaches every corner (issue #99), and with Large gaps a thin area between two lines fills.

**Drawings in time.** A vector block holds a sequence of drawings: **New Blank Drawing** (F7) and **Copy Drawing to Playhead** (F6). Hold, Reverse, Onion skin (up to 5 before and after), **Light Table**, Flip (hold Q) and **In-between** (1 to 5 drawings, Even or eased) are in the bar.

**Point animation.** Turn on **Animate Points** (Shift+K) and change a path at another frame: the path gets point keys and moves point by point. The keys show on a Points row in the Timeline. Since v0.89.0 point keys pick together with a lasso, Shift-click or Ctrl-click, move and Alt-stretch as one, take the easing of the whole pick, and copy and paste.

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

Since v0.89.0:

- The pen has **Smooth** (with its slider), **Rope** and **Off** steadying, as the Vector Brush has.
- **Line**, **Rectangle**, **Ellipse**, **Polygon** and **Star** draw outlines (Shift: square, circle, upright, 45 degree steps; Alt: from the centre). Make Scenes turns them into editable paths.
- **Duplicate Panel** (Ctrl+D, Cmd+D on a Mac, the panel's right-click menu, or the Movie menu) copies the picked panels. Ctrl-click and Shift-click pick several panels.
- The tool, color, sizes and steadying are kept for next time.

Related: [[User-Manual]] · [[Manual-Animating]] · [[Paint-Core]]
