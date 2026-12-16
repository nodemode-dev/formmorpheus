---
name: vector-objects
description: "How a FormMorpheus Vector drawing's object layers, groups and clipping masks work: the model on the block, the draw order and the non-destructive clip, the Objects panel tree, the object commands, Select Strokes on the Frames toolbar and Clipping Mask in the Layers menu. Use when object layers draw in the wrong order, a clip cuts the wrong thing, the Objects tree misses strokes, or when changing engine/vector-objects.ts, engine/vector-draw.ts, ui/frames-dock.ts, ui/vector-objects-state.ts or app/features/vector.ts."
---

# Object layers, groups and clipping in Vector drawings

## The model

`VectorDoc.layers` (engine/vector-types.ts) holds the block's object layers and groups, bottom first. A `VecObjLayer` has an id, a name, and the true-only flags `group`, `hidden`, `locked` and `clip`; `parent` names the group it sits in. Every stroke, fill and path may carry `obj`, the id of its layer. An item with no `obj`, or one whose layer is gone or is a group, is on the base layer (`BASE_OBJ`, the empty string), which always draws first. A block with no `layers` draws exactly as before 0.83.0. The layers belong to the block, so every drawing of it shares them, and Copy Drawing keeps each item's `obj`.

`engine/normalize.ts` keeps well-formed layers on load (an id and a name, true flags only, a parent only when it is a group in the list) and drops an `obj` that is not a string.

## Drawing and clipping

`paintTree` (engine/vector-objects.ts) turns a drawing into nodes, hidden branches dropped: a layer node holds `frameOn` (only its items, in their own order), a group node holds its children. `drawVectorFrame` takes the block's doc as its fifth argument and, when it has layers, walks the nodes in `paintNodes` (engine/vector-draw.ts). A node with `clip` is drawn on its own surface, masked with `destination-in` by the surface of the nearest sibling below it without `clip`, and laid on the canvas. Several clipping siblings in a row share that base. A clipping node with nothing under it draws as it is. Only the surfaces a clip needs are made; a block with no clip draws straight onto the canvas.

`frameSvg` does the same in SVG: one `g` per node, the base's content repeated in a `mask` with `mask-type="alpha"`, the clipped node wrapped in `g mask=`.

Hidden items are left out of `vectorPaints` (Stage picking); hidden or locked items are left out of the editor's `hit`, so they cannot be picked, moved or erased.

## The panel and the commands

`ui/vector-objects-state.ts` is what the panel and the editor share: the active layer per block (new strokes, fills, shapes and paths go on it through `VectorEditor.onObj`, Pen and Pencil through `host.style().extra.obj`), the layers chosen in the panel, the editor's pick, the row a menu was opened on, and `open`, which `app/features/vector.ts` sets to open the editor on Select Strokes with refs picked.

`FramesDock.patchObjs` adds, under the picked Vector block, `objRows` (top first, with depth) and, under each layer, `itemsOn` for the drawing at the Playhead, at most 600 rows in all. The row list is rebuilt only when its structure changes; active, chosen, picked, hidden, locked and clip are written in place by `markObj`.

The commands (`vobj-*` in app/features/vector.ts) act on `vecObjects.target` (the row a menu was opened on) else the active layer, through the pure ops `addObjLayer`, `patchObj`, `removeObj`, `shiftObj`, `groupObjs`, `ungroupObj`, `nestObj` and `assignItems`. Each is one Undo step.

`frames-layer-clip` (app/features/interfaces.ts) is the Layers menu's Clipping Mask: it sets `mask: 'clipping'` on every block of the layer, or `none` on all of them when all were clipping. The `vselect` button on the Frames tool rail opens the picked Vector block, or the one on the active layer at the Playhead, with Select Strokes.

## Checking a change

- Draw on a Vector drawing, open Objects: every stroke is under Base layer. Add a layer, draw: the new strokes are under it.
- Turn on Clipping Mask for the new layer over thick strokes on the base: only the overlap shows; off again, all of it is back. Export SVG: the same picture.
- Save, close, open: the layers, their flags and the items on them are kept.
- `npx vitest run` from `frontend/`.
