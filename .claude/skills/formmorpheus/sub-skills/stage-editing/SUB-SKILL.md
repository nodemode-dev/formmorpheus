---
name: stage-editing
description: "How the FormMorpheus Stage boxes, picks and edits content: the hugged box of a Group, Drawing, Flipbook or Vector drawing, picking only where a drawing paints, a part picked inside an animated group keeping its box, free scaling, one-way stretch and skew (the handles, Properties, the matrix order), and where that code lives. Use when a selection box is the wrong size or in the wrong place, a click picks the wrong content, a box lags behind its group, a squash, stretch or skew misbehaves, or when changing ui/stage-compose.ts, engine/transform.ts, ui/stage-view.ts, ui/stage-world.ts, ui/inner-pick.ts, ui/vector-hit.ts or engine/vector-bounds.ts."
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

## Transforms: free scale, stretch and skew

A content's own transform is T(pivot + move) R K S T(-pivot): scale, then skew, then turn, about its pivot (`ownMatrix` in `engine/transform.ts`). `Transform` holds `scale`, `stretchX`, `stretchY` (one axis's own share), `skewX` and `skewY` in degrees (absent: 0, held to 85 either way by `normalize`); the Move and Scale lane keys `scaleX`, `scaleY`, `skewX` (KX) and `skewY` (KY), and the keys hold the scale without the stretch, which multiplies them. Skew channels are keyed only once a content is skewed (`baseValues`, `setKeys`). Every place that maps a picture point to the Stage must use the same order: `ownMatrix`, `localToStage` and `stageToLocal` (Warp, Distort), `corners`, `keepCentre`, `toCentre` and `fromCentre` (`ui/stage-compose.ts`), the pivot overlay (`lin` in `ui/path-view.ts`) and `decompose`, which reads a shear back as Skew X so Parent and Move out of group keep the look.

The Stage's handles (`ui/stage-view.ts`):

| Handle | Plain drag | Shift | Ctrl or Cmd |
| --- | --- | --- | --- |
| Corner | scales each axis on its own, read along the turned axes | keeps the proportions | |
| Side node | stretches that one axis (every kind, Groups too) | scales the whole content about the opposite side | skews along that side: top and bottom Skew X, left and right Skew Y; Shift with it steps by 15 degrees |

In Keyframe and Perform an edit writes Move keys at the Playhead about the pivot; in Compose it sets the transform about the hugged box centre, or moves the whole motion (`composeMotion`, which shifts the slant too) when the content has Move keys. A skew grab's `half` is the grabbed side's distance from the point it slants about (the pivot when keyed, else the box centre), with its sign in `sign`, so the side stays under the pointer. Properties shows Scale X %, Scale Y %, Skew X and Skew Y.

Inside a Vector drawing, the Select Strokes transform box (`boxAffine` in `ui/vector-editor.ts`) does the same for the picked items, written into the drawing by `transformItems`: a corner scales each way (Shift keeps proportions), an edge handle stretches one way, Ctrl or Cmd on an edge handle shears about the opposite edge (Shift: 15 degree steps), and the knob turns. `hoverCursor` names the handle's action. An agent sets the same values with the `transform_content` MCP tool (`app/agent-transform.ts`), with the same rules.

## Snap in the vector editor

`snapOnFrame` in `engine/vector-snap.ts` is the one place that decides where a point snaps in a drawing: path points, line ends and any extra points (the movie frame's corners for Pen and the shapes, a line's own start for the brush) first, then, when `lines` is asked for, the nearest place along any brush line or path. A point wins over a line unless the line is closer by more than half the reach. The reach is Low, Medium or High (6, 12, 20 screen pixels, `SNAP_REACH`), chosen beside the magnet and kept as `formmorpheus.vecSnapLevel`. In `ui/vector-editor.ts`, `snapped` serves Pen, Curvature and the shapes; `snappedLine` serves the brush at its start (press) and its end (release), the end searched from `aheadOf` (the drawn line carried on past the smoothing lag) before the pen itself, so the join follows the line's own direction. A line that snaps back to its own start (offered only once it has gone three reaches away) closes when Close is on.

## Checking a change

- Draw a small Vector drawing in Frames (Vector Drawing under the Layers panel's plus button, a scribble and a rectangle, Done): its box must hug the ink, and a click on content beside it must pick that content.
- Animate a group (Keyframe mode, move it between two frames), pick a part from the Layers panel at the later frame: the part's box must sit on the part.
- Drag a corner sideways: only the width changes; with Shift both do. Ctrl-drag a side node: the picture and its box slant together, and Undo puts both back. Do it in Compose and Keyframe, and on a content with an anchor away from its centre.
- Run the layout audit and `npx vitest run` from `frontend/`.
