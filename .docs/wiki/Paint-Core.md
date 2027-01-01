# Paint core

`frontend/src/paint/` is the Draw & Paint engine: typed arrays and maths, no `document`, no `window`. `OffscreenCanvas` is allowed only in `doc.ts`, which composites layers and encodes PNG.

## Pixels

A `Raster` is straight-alpha RGBA8 in `ImageData` layout, so it moves to and from a canvas with no conversion. Work is done in dirty rectangles on reused buffers.

## Parts

| File | Role |
|---|---|
| `types.ts` | the contract: Raster, Brush, PenSample, Mask, PixelPatch |
| `brushes.ts` | the library: 18 brushes in 7 sets (Sketch, Ink, Paint, Chalk, Airbrush, Texture, Wash) |
| `tips.ts` | procedural brush tips and paper grain |
| `dynamics.ts` | pressure curve, size and flow ranges, tilt, a seeded random generator |
| `input.ts` | pointer events to pen samples, coalesced points, streamline smoothing |
| `stroke.ts` | the CPU stroke engine: paint, smudge, erase |
| `doc.ts` | layers, structure edits, compositing, PNG encode and decode |
| `history.ts` | the paint document's undo: pixel patches and layer snapshots. The studio (`ui/paint-view.ts`, `step`) takes these and the movie's steps in the order they were made (v1.16.1) |
| `quickshape.ts` | QuickShape: the clean shape a rough stroke means, and its outline as points (`fitShape`, `shapePoints`); `ui/paint-quick.ts` keeps the time |
| `fill.ts` | flood fill, the fill that takes its edges from another picture (`fillByEdges`, v1.16.0), selection fill and clear |
| `select.ts` | masks: shapes, combine, extract, outline |
| `transform.ts` | affine, perspective and mesh resampling |
| `filters.ts` | Hue Saturation Brightness, Gaussian blur, sharpen, noise, lens blur |

## Layers, groups and masks

A Drawing holds layers and groups. A layer can carry a mask that can be enabled, inverted, applied or deleted. `viewmath.ts` holds the maths of the rotating canvas, the quick pinch and the loupe. `transform.ts` also holds the 4 x 4 to 8 x 8 mesh, its bending handles and the nudge.

## Filters shared with Keyframes

The same filter maths runs destructively on a layer in Draw & Paint and live per frame on a rendered surface for Keyframe filters.

## The UI side

`frontend/src/ui/paint-gestures.ts`, `paint-loupe.ts`, `paint-drop.ts` and `paint-predict.ts` hold hold-to-repeat, the loupe, the color drop threshold and the screen-only predicted tail of a stroke. `frontend/src/ui/paint-view.ts` hosts the canvas; `frontend/src/ui/paint-tools.ts` builds Select, Transform and Filters; `frontend/src/ui/brush-panel.ts`, `frontend/src/ui/colour-panel.ts` and `frontend/src/ui/layers-panel.ts` are the panels; `frontend/src/ui/panel-float.ts` lets Brushes and Drawing Layers float (v1.16.0). `frontend/src/ui/flip-strip.ts` is the Flipbook's frame strip. Each finished action is one paint undo step, and finishing the drawing stores the result as one movie edit.
