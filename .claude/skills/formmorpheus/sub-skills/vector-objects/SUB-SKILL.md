---
name: vector-objects
description: "How a FormMorpheus Vector drawing's object layers, groups and clipping masks work: the model on the block, the draw order and the non-destructive clip, the one Objects panel (the Vector Studio's, from formvector), its keys and canvas menu, Select Strokes on the Frames toolbar and Clipping Mask in the Layers menu. Use when object layers draw in the wrong order, a clip cuts the wrong thing, a mask or group key does nothing in the Studio, a double-click does not open a drawing, or when changing ui/vec-studio/studio.ts, ui/frames-dock.ts, ui/stage-view.ts or app/features/vector.ts."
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

Since 0.94.0 a Vector drawing has one Objects panel: the Vector Studio's (`vs-objects` in ui/vec-studio/studio.ts), formvector's `LayersPanel`, the same as FormPath's. The old object-layer rows of the Frames dock's Objects tab, their bar, row menu, drag and drop, `ui/vector-objects-state.ts`, `engine/vector-layers.ts` and the `vobj-*` commands are gone. With a Vector block picked, the Objects tab shows one button, `vector-objects` (app/features/vector.ts), which calls `VecStudio.openObjects(id)`: the Studio opens on the Selection tool with its Objects panel revealed. A double-click on the block's row in that tab does the same (`DockHooks.vectorObjects`).

Inside the Studio, `VecStudio.objectKey` runs the command of formvector's `layerMenuItems` whose `keys` the key press matches (Group, Ungroup, Make and Release Clipping Mask, Make Compound Path, Arrange, Select Above and Below), leaving Undo, Redo and the clipboard to the Studio and the movie. A right-click on the Studio's canvas opens formvector's `LayerMenu`. Masks are the library's: a clip group (`group.clip`) and a layer clip (`layer.clip`, set by the panel's foot button through `updateNode`, so a sublayer works too). Since 0.95.0 the Studio sets the library's `clipStyle = 'under'`, so both get `clipUnder`: the first (bottom) child clips the rest, its fill drawn under them and its stroke over them, and it keeps its paint through Release, as in Rive. A clip group without `clipUnder` (0.94.0 and earlier) still clips with its top child; `clipIndexOf` finds the clipper of either kind. The Studio follows its movie (`follow`): it closes when the movie closes or changes, and when the drawing's layer is hidden or locked; `blocked(id)` gives the reason that greys out Edit Drawing and Edit Objects. `clipBelow` on a layer, the old panel's clip to the layer below, is still drawn by the library's renderer for drawings that have it.

The Stage opens a Vector drawing on one double-click (`StageView` `dbl`), also when it is a part inside a group.

`frames-layer-clip` (app/features/interfaces.ts) is the Layers menu's Clipping Mask: it sets `mask: 'clipping'` on every block of the layer, or `none` on all of them when all were clipping. The `vselect` button on the Frames tool rail opens the picked Vector block, or the one on the active layer at the Playhead, with Select Strokes.

## Checking a change

- Draw two overlapping shapes in the Studio, select both, Ctrl+7: one Clip Group in the Objects panel, the lower shape shows only inside the top one, in the Studio and on the Stage after Done; Alt+Ctrl+7 releases it.
- In Frames, pick the Vector drawing: Objects shows only its row and Edit Objects in the Vector Studio, which opens the Studio at its Objects panel. Group the drawing with another block and double-click it on the Stage: the Studio opens at once.
- Save, close, open: the layers, their flags and the items on them are kept.
- `npx vitest run` from `frontend/`.
