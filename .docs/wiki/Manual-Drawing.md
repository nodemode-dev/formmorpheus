# Manual: drawing

FormMorpheus draws in three ways: **Vector drawings** (strokes, fills and paths that stay editable), **Drawings** in Draw and Paint (pixels, with brushes and layers) and **Flipbooks** (frame-by-frame pixel animation in one block). **Symbols** reuse a piece of animation. The long form is "Vector drawings", "Symbols", "Draw and Paint" and "Flipbooks and onion skins" in `docs/MANUAL.md`.

## Vector drawings

Add one with Content, **Vector Drawing**, or the Brush in the Frames tools column. Double-click it, or Content, **Draw on Vector Drawing**, to open it in the **Vector Studio**. **Done** or Enter closes it. Escape cancels what the tool is doing, then leaves an isolated group, then clears the selection; since v0.93.0 it never closes the Studio or its floating tool panel. Since v0.87.1, Done with nothing drawn removes the empty drawing and the layer made for it.

**The Vector Studio (v0.92.0)** uses the tools of formvector, the vector library FormMorpheus shares with FormPath (see [[Formvector]]): the same tools, icons, names, shortcuts and settings as FormPath, grouped the same way, in a tool rail down the left with an option bar along the top. A held press or a right-click on a slot lists its other tools; the ••• slot holds hidden tools and **Edit Toolbar...**. Since v0.93.0 the rail sits in the Frames and Dream tools column's own spot, at its width, so opening a drawing moves neither the Stage nor an open Build panel. The rail is one column by default; its top chevron switches to two (slots in pairs row by row, each family of tools from a new row), as in FormPath, and the choice is kept. Tools that do not fit scroll (wheel or trackpad), with the menus' fade and chevron at the bottom while more tools are below; picking a tool by its key scrolls its slot into view. Fill and Stroke and the drawing mode stay fixed under the tools. Drag the rail's grip off its edge, or use **Float Tools** (the rail's right-click menu or Window), to float it as a panel; drag it back to the window's left edge, double-click its title row, press its pin or use **Dock Tools** to dock it. Its place, columns and floating state are kept.

| Group | Tools (keys) |
|---|---|
| Select | Selection (V), Direct Selection (A, points, handles and the lines between them), Group Selection, Magic Wand (Y), Lasso (Q) |
| Draw | Pen (P), Add and Delete Anchor Point (= and -), Anchor Point (Shift+C), Curvature (Shift+~), Line Segment (\\), Arc, Spiral, grids, Rectangle (M), Rounded Rectangle, Ellipse (L), Polygon, Star, Flare |
| Freehand | Pencil (N), Smooth, Shaper (Shift+N), Path Eraser, Join, Paintbrush (B), Blob Brush (Shift+B), Vector Brush (Shift+F), Eraser (Shift+E), Stroke Eraser (Shift+Z), Scissors (C), Knife |
| Transform | Rotate (R), Reflect (O), Scale (S), Shear, Reshape, Free Transform (E), Pin Warp (J), Width (Shift+W) |
| Warp | Warp (Shift+R), Twirl, Pucker, Bloat, Scallop, Magnet (Shift+K, pulls points by radius and adds none), Crystallize, Wrinkle |
| Paint | Eyedropper (I), Measure, Dimension (Shift+I), Gradient (G), Mesh (U), Shape Crafter (Shift+M), Fill Regions Bucket (K) and Selection (Shift+L), Fill (Shift+Y), Close Gap (Shift+U), Interlace (Shift+J), Blend (W) |
| More | Perspective Grid (Shift+P) and Selection (Shift+V), Symbol Sprayer (Shift+S) and the symbol tools, the graphs (Shift+G), Type (T) and its variants, Glyph Touch (Shift+T), Artboard (Shift+O), Hand (H), Rotate View (Shift+H), Zoom (Z) |

**Which tool works on what.** A tool that cannot act on the selection (or, with nothing selected, on the drawing) is dimmed, with the reason in its tooltip and in the option bar; a press on the Stage shows the reason instead of doing nothing, and where one click helps the option bar offers it (**Convert to Path** for brush strokes). Tools that draw new things dim only while the object layer is hidden or locked.

**Brushes of your own (v1.3.0).** **New Brush** in the Paintbrush's option bar makes a calligraphic or bristle brush, or a scatter, art or pattern brush from the selected artwork; **New Style** in the Vector Brush's makes a style from a built-in kind or from the selection. Both show a picture while you set them up. **Keep in My Brushes** and **Keep in My Styles** put them in the lists of every drawing and movie. The **Brushes** and **Brush Libraries** panels have FormPath's libraries, **Save Brushes...** and **Open Brush Library...**; a brush file (`.fpth`) opens in both apps.

**Fill a shape and move it (v1.3.0).** Choose a **Fill** color, press Shift+Y and click inside the shape; **Fill gaps** and **Close Gap** (Shift+U) deal with openings. Selection moves the line and its fill together, and a double-click on a fill picks it with all the lines around it. Direct Selection and Group Selection pick one part.

**Brushes and styles (v1.3.0).** The Paintbrush's **Brush** list has Basic and FormPath's eight starter brushes (3 pt. Round, 5 pt. Flat, Ink Taper, Leaf Art, Dot Scatter, Star Scatter, Dash Dot Pattern, Round Bristle). The Vector Brush's **Brush Style** list has Plain, the styles of the drawing's Style Palette and fourteen built-in ones, from Tapered and Rough to Stars, Hearts and Mixed shapes; a built-in one comes into the Style Palette with its first stroke.

**While you draw (v1.2.0).** The Pencil, Paintbrush, Blob Brush and Vector Brush show the line in its width, color and brush as you draw it, and a ring at the pointer shows the width before you start. The erasers erase while you drag, one Undo step for each drag; the Eraser cuts brush strokes, paths and shapes, or only what is selected.

**Snap (v1.2.0).** A small box shows where a line will start or end on another line. **Snap** (Off, Low, Medium, High) in the option bar is one setting for the Vector Brush, Pencil, Paintbrush, Eraser and Stroke Eraser. It starts at Low.

**Fills, the Blob Brush and Width (v1.13.0).** A fill goes up to the middle of its lines, so no gap shows when the shape is stretched or squashed; a shape filled before keeps its old edge until you delete that fill and fill it again. The Blob Brush has the Vector Brush's options, **Auto Close** and **Auto Fill** among them, with settings and a Snap of its own (off at first). A stroke keeps its **Cap** and **Corner** when the Width tool changes it.

**Handles of a point (v1.9.0).** With points picked, the option bar of Direct Selection, the Lasso and the Anchor Point tool has **Handles**: **Straight**, **Mirrored**, **Detached** and **Asymmetric** (in one line, lengths of their own). It works on several points at once. A double-click on a point switches between Straight and Mirrored. Points and handles are larger and are taken from farther away.

**Freehand selection (v1.2.0).** **Select by** Rectangle or Freehand in the option bar of Selection and Direct Selection. A loop picks what lies wholly inside it; Shift adds, Alt takes away, and **Include Intersection** (Selection) also picks what the loop only touches. On the Stage, Edit, **Freehand Selection** picks whole objects with a loop drawn from an empty part of it; Shift adds, and hidden and locked layers are left out.

**Keys.** With the Studio open and the Stage focused, the tool keys are FormPath's; the same letters keep their FormMorpheus meaning everywhere else. Inside the Studio: Shift+Q flips (Q is the Lasso), Animate Points has no key (Shift+K is the Magnet), Alt+, and Alt+. step drawings, F7 and F6 make a new or copied drawing, Shift+X swaps Fill and Stroke, D sets the default, , . / make the active one a color, a gradient or none, Shift+D cycles Draw Normal, Behind and Inside.

**On the block as placed.** The Studio follows the block's Rotation, Scale, Skew and the Stage's turn exactly, so points, handles and the Magnet circle sit on the drawing, at FormPath's size and shape on any block. Free Transform's and the Perspective Grid's widgets sit beside it upright, and the tools' exact-value dialogs (Rotate, Reflect, Scale, Shear, Corners, a shape's size, Width Point Edit, Graph Data and Type, Define Grid) open as in FormPath. One Magnet drag is one **Undo Magnet** step; a drag with no point inside the circle does nothing. The Type tools' **Font** list is FormMorpheus's fonts, each loaded the first time text uses it, and pattern swatches show the pattern itself.

**The panels** dock on the right: **Color**, **Swatches** (with Create Swatch Info), **Swatch Libraries** (FormPath's libraries by folder, User Defined, ASE in and out), **Brushes** and **Brush Libraries** (the Paintbrush's brushes, FormPath's libraries, My Brushes), **Pattern Options** (Make Pattern and the pattern's tile), **Gradient** (FormPath's, so color fills and gradient fills work as in FormPath, with FormPath's Color Picker), **Linked Palette** (linked palettes), **Style Palette** (the custom styles as thumbnails; a kind under New Style makes one and gives it to the selection, on its line or its fill), **Brush Strokes** (Smooth Lines, Thicker, Thinner, Weld, Split, Convert to Path, Convert to Stroke) and **Objects** (the object layers, as FormPath's Layers panel).

**Where the 0.91.0 tools went.** Select Strokes is Selection, Edit Points is Direct Selection, Line Width is Width, Draw Behind is the drawing mode, Round, Grow, Shrink and Reverse are the shared corners, Offset Path and Reverse Path Direction, Add, Subtract, Intersect, Exclude and Merge are Pathfinder, and Direct Selection keeps its Falloff. Moved into the shared tools: **Fill** (Shift+Y, with Fill gaps) and **Close Gap** (Shift+U) in the Shape Crafter group, the **Stroke Eraser** (Shift+Z, with the Erase menu: Cut Everything, Cut Lines, Cut Fills, Cut Picked, Whole Lines), the Vector Brush's snap (the shared **Snap** since v1.2.0), and the stroke actions in the Brush Strokes panel.

**Style kinds** of the Style Palette's custom styles:

| Group | Kinds |
|---|---|
| Generated fills | Linear gradient, Radial gradient, Checker, Stripes, Dots, Noise |
| Vector brushes | Tapered, Rough, Dashed, Zigzag, Wavy, Calligraphic |
| Custom styles | Dots along, Stars, Hearts, Leaves, Diamonds, Flowers, Drops, Mixed shapes, Selection stamp |

**Stamp settings**, after Moho's Stroke Brushes: Stamp size, Size variation and Variation scale, Spacing, Follow the line, Scatter, Angle jitter, Angle drift, Hue drift, Brightness drift, Pressure sets opacity, Merge overlaps, One shape per stamp, Random order, and Line boil with Boil every (frames), which moves the stamps every few frames. A custom style on a fill (Apply to Fill) covers the shape with its stamps.

**Line boil on the Timeline (v0.98.0).** The boil plays in the open Vector Studio. **Boil Start**, under Line boil in the Style Palette and beside Done in the animation bar, sets a key at the Playhead that keeps the whole Style Palette as it is now; the drawing boils with that look until the next key. **Boil Stop** holds it still. Change the palette and press Boil Start further along for a different boil. A filled square on the Timeline is a Start, a hollow one a Stop. Since v0.99.1 the buttons act on the selected objects, each with its own channel and timing (**Mouth · Line boil**); with nothing selected they act on the whole drawing.

**The color picker (v0.89.0).** Every color swatch outside the Vector Studio opens the app's own picker: **Wheel**, **Field** and **Sliders**, alpha, Hex, an eyedropper, **Recent colors** and **Saved colors**. On Linux it replaces the desktop's color dialog.

Fixed in v0.87.1: a Fill (K) inside shapes drawn with the Line tool now reaches every corner (issue #99), and with Large gaps a thin area between two lines fills.

**Drawings in time.** A vector block holds a sequence of drawings: **New Blank Drawing** (F7) and **Copy Drawing to Playhead** (F6). Hold, Reverse, Onion skin (up to 5 before and after), **Light Table**, Flip (hold Shift+Q) and **In-between** (1 to 5 drawings, Even or eased) are in the animation bar.

**Auto Drawing (v1.2.0).** Move the Playhead and draw: in the middle of a held drawing a new empty one takes the rest of its hold, and before or after the block the block grows to the Playhead. Content, **Auto Drawing** or the button beside New Drawing sets it: **Off**, **Empty Frames** (only before and after the block) or **Empty and Held Frames**, which is how it starts. The new drawing and its first line are one Undo step, and a press that leaves no mark adds nothing. Erasers and fills never add a drawing: on a held frame they change the drawing that holds there. While Animate Points is on you draw into the held drawing.

**Point animation.** Turn on **Animate Points** in the animation bar and change a path at another frame: the path gets point keys and moves point by point. The keys show on a Points row in the Timeline. Since v0.89.0 point keys pick together with a lasso, Shift-click or Ctrl-click, move and Alt-stretch as one, take the easing of the whole pick, and copy and paste.

**Object layers.** The Objects panel groups, drags, folds and hides a drawing's strokes, fills and paths. See [[Manual-Screen-and-Panels]].

**The shape bar on the Stage.** With one Vector drawing picked (no need to open it, since v0.87.1), Add, Subtract, Clip, Merge, Blend, Weld and Split act on all its shapes at the Playhead through the shared operations (Pathfinder, the clipping mask, Blend and the Brush Strokes actions). Since v0.95.0 Clip clips as Rive does: the lowest shape clips the ones above it and keeps its fill and stroke. Several separate drawings picked together leave these grey: they would have to be merged into one drawing first.

**SVG.** File, **SVG as Vector Drawing...** brings an SVG in as strokes and fills; File, **Drawing as SVG...** saves the drawing at the Playhead.

## Draw and Paint

Add a **Drawing** and double-click it on the Stage (or choose **Edit Drawing** or **Edit Flipbook** from its layer's right-click menu, use the Edit pill on the Timeline, or press **Raster** in the title bar) to enter the canvas. Enter or Escape finishes.

Since v1.0.5 the Timeline, the Layers panel and Properties stay in use beside it: **Timeline** in the bar gives the canvas the whole window instead, and **Movie** shows or hides the rest of the movie under and over the picture. **Rasterize...** (Content menu, or a block's right-click menu) turns a Vector drawing, text, shape, picture or group into a Drawing or Flipbook; **Preserve Layer FX** keeps its effects live.

- **Brushes.** Several hundred brushes in sets, plus Recent and your imported libraries. **Paint** (B), **Smudge** (S) and **Erase** (E); click the active tool again for the brush panel. Size and opacity sliders, `[` and `]` for size, four remembered values per slider.
- **Layers** (L): blend mode and opacity, clipping, alpha lock, rename, duplicate, merge down, clear, delete, groups and masks.
- **Color**: disc, squares, harmony, value sliders and palettes. Drag the swatch onto the canvas to fill; keep dragging sideways for the threshold. Hold Alt (or touch and hold) for the eyedropper loupe.
- The bottom capsule switches **Paint**, **Select** (Automatic, Freehand, Rectangle, Ellipse), **Transform** (Freeform, Uniform, Distort, Warp with a 4 x 4 to 8 x 8 mesh) and **Filters** (Hue, Saturation, Brightness, Gaussian Blur, Sharpen, Noise, Lens Blur).
- **QuickShape**: hold still at the end of a stroke and it snaps to a clean line, arc, ellipse, box, triangle or polygon, with every brush since v1.16.1. It is on for the pen; Settings, Prefs turns it on for the mouse.
- **Undo** and **Redo** take strokes and what you did on the frame strip or the Timeline in the order you did it (v1.16.1).
- Wheel pans, Ctrl+wheel zooms, Space drags, 0 fits, R resets the rotation. Two fingers pan, zoom and turn together.
- Brush files: drop one on the brush library, or use its import button, to preview and pick what to import.

## Flipbooks and onion skins

A Flipbook is frame-by-frame animation inside one block, with one or more tracks of frames. Open it to draw; the frame strip floats over the canvas with **Add frame** and **Add track**. A frame can hold for several movie frames. Since v1.2.0 Auto Drawing counts here too: a brush stroke in the middle of a held frame, or after the last one, goes on a new empty frame at the Playhead. Onion skin settings are on the Onions tab of the Draw and Paint settings. Right-click a row for row masks. **Mini preview** loops the Flipbook in a small window. Content has **Convert to Flipbook** and back.

Since v1.16.0:

- Drag the **Playhead's handle** on the strip's ruler to scrub the frames in view, or click a number to go there. **Drag to scrub** is for long ways.
- **Split Content with Drawing** and **Split Content without Drawing** cut a held frame at the Playhead. They sit with Add frame beside Next drawing, and in a held frame's menu.
- **Duplicate without Drawings** in a track's menu makes an empty track with the same frames and lengths.
- **Add Reference Fill Track** in the menu of the track with your lines makes such a track below it, for colors: fills on it stop at the lines above. **Add Reference Fill Layer** in a layer's menu does the same inside one drawing. **Reference for Fills** sets or ends it for tracks and layers you have already.
- Drag the **Brushes** or **Drawing Layers** panel off by its grip, as the Color panel, and it stays open while you paint. Double-click the grip to dock it.

Since v1.16.1 **Play** on the strip plays the movie's sound too, with or without the Timeline, and Ctrl+Z takes back what you did on the strip.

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
