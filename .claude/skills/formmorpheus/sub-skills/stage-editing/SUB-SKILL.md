---
name: stage-editing
description: "How the FormMorpheus Stage boxes, picks and edits content: the hugged box of a Group, Drawing, Flipbook or Vector drawing, picking only where a drawing paints, a part picked inside an animated group keeping its box, and where that code lives. Use when a selection box is the wrong size or in the wrong place, a click picks the wrong content, a box lags behind its group, or when changing ui/stage-view.ts, ui/stage-world.ts, ui/inner-pick.ts, ui/vector-hit.ts or engine/vector-bounds.ts."
---

# Stage editing

The Stage draws one box round the content it edits: a top-level block, or the part picked inside the selected group (`ui/inner-pick.ts`). The box, its handles, the pivot and every drag are worked out in the content's own picture space (movie pixels from the movie's top-left, before its move, scale and turn) and carried to the screen by a matrix. Two questions decide almost every Stage bug: what box does the content draw, and which matrix carries it.

## What box a content draws

| Kind | Box | Where |
| --- | --- | --- |
| Shape, Solid, masked Adjustment | the shape's own extent, stroke included | `stageBox` in `engine/shape-ops.ts` |
| Image, Video | the picture's size, centred | `leafBox` in `ui/stage-world.ts` |
| Text | the laid-out text box | `layoutText(...).inner` |
| Drawing, Flipbook | the ink of the visible layers, read from the decoded pictures | `layersInk` and `inkIndex` |
| Vector drawing | the union of its fills, brush strokes and paths at the frame shown, lines included | `vecFrameBox` in `engine/vector-bounds.ts` |
| Group | the union of its parts' drawn boxes, through each part's world matrix | `hugBox` and `groupInto` |

`hugBox` is the entry for Groups, Drawings, Flipbooks and Vector drawings. A null answer (nothing drawn) keeps the full movie frame, so a blank drawing can still be found and clicked. Results are kept per content object and frame; every edit makes a new object, so nothing goes stale.

Vector paths with point keys are posed at the same time the renderer uses (`vectorFrameAt`: the drawing's index from `srcFrame`, then the time since that drawing started). Lines reach past the centre line by half their width, all of it outside the edge for an Outside line, twice that for square ends or mitred corners.

The Warp and Distort mesh area is a different thing: `contentRect` in `engine/warp-draw.ts`, still the full canvas for Vector drawings, because saved meshes hold offsets in that space. Do not point it at the hugged box without a migration of every saved Warp and Distort lane.

## Picking

`pick` in `ui/stage-view.ts` walks the tracks top first and takes the first content whose box holds the pointer. A Vector drawing must also paint there (`drawnAt` in `ui/inner-pick.ts`, which calls `vectorPaints` in `ui/vector-hit.ts`): its fills, strokes and paths are tested against the renderer's own Path2D objects within a few screen pixels, so the empty parts of a sparse drawing reach what is under it. Inside a group, `partAt` does the same per part, and Shapes are tested by outline and stroke (`shapePaints`). Once a content is selected, a press anywhere in its box drags it (`onSelected`), so a thin drawing is easy to move.

## Parts inside groups

`screenMat` in `ui/stage-world.ts` is the matrix from a content's parent space to the screen. It is null only when nothing is above the content: no camera, no parent link, and not inside a group (`inGroup` in `engine/transform.ts`). For a part in a group it is the group chain's world matrix at the current frame, so the box, handles, pivot, motion path and drags follow the group's own animation. `postMatrix` follows the same rule for the Warp handles and the motion path. The renderer calls `postMatrix` only for top-level content or nested inside a group's draw, where the group is already applied, so its pictures do not change.

## Checking a change

- Draw a small Vector drawing in Frames (new frame-by-frame layer, a scribble and a rectangle, Done): its box must hug the ink, and a click on content beside it must pick that content.
- Animate a group (Keyframe mode, move it between two frames), pick a part from the Layers panel at the later frame: the part's box must sit on the part.
- Run the layout audit and `npx vitest run` from `frontend/`.
