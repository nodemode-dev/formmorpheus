# Engine (the movie engine)

`frontend/src/engine/` is the part that knows what a movie is. It never touches the DOM.

| File | Role |
|---|---|
| `types.ts` | the movie model: Movie, Track, Content, FlipTrack, Key, KeyLane, Ease |
| `model.ts` | constructors, ids, size and duration limits |
| `ops.ts` | pure edits on tracks and content: move, trim, split, duplicate, group, masks, blend |
| `flip-ops.ts` | Flipbook edits: frames, holds, splits, tracks, empty copies and the reference track for fills (v1.16.0), conversion to and from tracks of drawings |
| `key-ops.ts`, `keys.ts` | keyframe edits and evaluation of lanes |
| `key-select-ops.ts` | edits of several picked keys at once, on any blocks at any depth: move, stretch, ease, delete, loop |
| `key-clip-ops.ts` | keys copied from several blocks and where they go: back home, onto the block of the layer that plays there, or onto the parts of another group by name (v1.5.0) |
| `key-loops.ts` | loops on keys (repeat, additive, back and forth): set, read, checked on load and written out as plain keys |
| `perform.ts` | capture of a drag as keys, smoothing and reduction |
| `schematic-ops.ts`, `schematic-parents.ts` | the Schematic's nodes, links and places: Stage and FX, and the trees of Parent (`parentGraph`), which name every node by its layer and open groups and skeletons (v1.12.0) |
| `history.ts` | undo steps, merging of drags, recovery points, and a step that goes below newer ones because its picture took a while to save (`recordUnder`, v1.16.1) |
| `part-fade.ts` | which parts of a group are drawn whole before they fade (`fadesWhole`), on both drawing paths (v1.16.1) |
| `engine.ts` | the live object: movie, selection, mode, playhead, playback, jobs, events |
| `render.ts` | draws a movie frame to a canvas, on the processor or through the GPU compositor |
| `frontend/src/engine/gpu/` | the WebGL2 compositor: shaders, textures and a probe that decides whether it is used |
| `warp-draw.ts` | draws Warp, Distort and Mesh as textured triangles, as many as the bend is sharp (`bentGrid`, `careFor`) and from a picture as dense as it is stretched (`sharpFor`); what goes on across the edge of the box goes along (`spillQuads`) (v1.17.0) |
| `ink-lines.ts`, `ink-middle.ts` | the drawn lines of a picture: the colors they are in, their middles with the width at every place, and the picture without them (`inkOf`) (v1.17.0) |
| `even-lines.ts` | Keep Line Width: the lines of a block kept for the next frame (`linesOf`), its picture without them (`unlined`), and both drawn bent (`drawEven`) (v1.17.0) |
| `spill.ts` | whether a picture is drawn on across the edge of the box that is bent (`crossesEdge`) (v1.17.0) |
| `mesh-net.ts` | the net of a Mesh (`Content.mesh`): points, outlines and drawn edges, their edits, Generate, and the constrained Delaunay triangles over it (`netShape`) (v1.9.0) |
| `mesh-lines.ts` | the straight lines of a net (`MeshNet.lines`): the points where they cross and end, laid anew after every edit with their ids kept (`layLines`), lines added, moved and spaced evenly, in squares or by the picture's shape (v1.10.0) |
| `mesh-reach.ts` | how far a pull on picked points of a Mesh reaches: the share of every point round them by distance and falloff (`takenAlong`, `pullAt`) (v1.11.0) |
| `mesh-draw.ts` | a Mesh at a frame: its points' values, the slope of the picture at each point (`fieldOf`), the triangles (`bentQuads`), the bend that goes before the block's bones (`meshFirst`) (v1.9.0), and the one for a block's own paths (`meshCarry`) (v1.15.0) |
| `mesh-bend.ts` | the smooth surface through the points of a Mesh (`Bend`): one cubic patch over every box, a cubic triangle elsewhere (v1.15.0) |
| `vector-mesh.ts` | a Mesh, Warp or Distort on a Vector drawing: which drawings bend as paths (`bendsPaths`), and their points and handles bent (`meshLayers`). A Shape's outline is bent in `shape-draw.ts` (v1.15.0) |
| `bend-paths.ts` | a Warp or Distort on paths (`warpCarry`), and the bends of a group taken into the space of what it holds (`carriedInto`) (v1.15.1) |
| `mesh-ops.ts`, `mesh-trace.ts` | keys of a Mesh's points, the net changed while its motion stays (`withNet`); the outline traced from a picture's alpha (v1.9.0) |
| `warp-box.ts` | the box a new Warp or Distort lane bends (`warpBoxOf`) and the commit hook that keeps it on the lane (`stampWarpBoxes`, v0.90.0) |
| `ink.ts` | what a Drawing, Flipbook or Vector block draws: `inkIndex` reads each picture's ink once at a reduced size, `drawnInk` gives the block's box at a frame. The Stage's hugged box, the bones skin and the Warp and Distort box read it (v0.90.0) |
| `bones.ts` | the mesh a skeleton bends a picture with: weights (`weigher`), how points move in a pose (`bender`), the triangles (`boneQuads`) and their order (`boneSheets`) |
| `bone-pose.ts` | where the bones stand at a frame (`bonePose`): the keys, then follow, smart poses, limits, targets and springs; and what a drag does to the channels (`draggedPose`) (v1.4.0) |
| `bone-rig.ts` | edits of a skeleton: joints, hanging and removing bones, the ready skeletons and fitting them to the picture, kept, flipped and smart poses, painted weights (v1.4.0) |
| `bone-ground.ts` | where a drawing has ink, a bone's distance along it, and the width of the limb it runs through (v1.4.0) |
| `vector-bones.ts` | bones in a Vector drawing: which bones move which shape (`tiesOf`), the shapes bent by their own points (`bendLayers`) (v1.4.0), each on a mesh of its own (`gridOf`), and the map of their weights (`shapeMaps`) (v1.6.0) |
| `bone-parts.ts` | a skeleton on a group whose drawings bend one by one: which bones each drawing goes with (`fitOf`, `tiesOf`), its own way of binding laid over the group's (`wayOf`), and how a renderer is to draw it: by a bone's matrix, by its own points, or on a mesh (`heldAs`). Drawings on the same bones share one ground (`kinWith`) (v1.6.0) |
| `drawing-parts.ts` | the layers of a Drawing and the rows of a Flipbook as the drawings of a group (`asGroup`), so that `bone-parts.ts` moves them one by one (v1.6.0) |
| `flip-draw.ts` | draws Flipbook rows, including row masks |
| `subtitles.ts` | the subtitle cues and their one look (`Movie.subtitles`): edits that return a new movie, cues from a sound's `spoken` words or from timed lines, and `drawSubtitles`, which `render.ts` calls over the finished frame |
| `scene-fx.ts` | scene effects (`Movie.sceneFx`): the 13 kinds, edits that return a new movie, and `drawSceneFx`, which `render.ts` calls over the content, outside the camera and before the subtitles |
| `scene-marks.ts`, `scene-ops.ts` | scenes (`Movie.scenes`): named stretches of the one timeline, and the edits that move, copy, open up or drop a stretch with the content, keys, camera keys, markers, subtitles and scene effects in it |
| `camera-moves.ts` | the ready-made camera moves, each written as camera keys from a frame for a length |
| `walk-to.ts` | Walk To Here, Walk In and Walk Off: move keys for the stretch plus the walk action over the same frames |
| `frontend/src/engine/cast/views.ts` | the front, three-quarter, side and back views of a built character, and the flip (`CastSpec.view`, `CastSpec.flip`) |
| `layer-ops.ts` | the Layers panel's model: the layer tree, kinds, colour labels, pins, adding, moving and deleting layers, and Library drops on a layer |
| `vector-types.ts` | the Vector drawing's document (`VectorDoc`): frames, strokes, fills, paths, object layers and, since v0.88.0, `VectorDoc.base`, the base layer's `hidden` and `locked` |
| `vector-objects.ts` | the object layers and groups of a Vector drawing: `objState` and `paintTree` (what draws and in what order, obeying hidden, locked and clipping), `hasObjLayers`, `groupPick` (one group of every picked layer, group, base-layer item, stroke, fill and path, v0.88.0), `placeObj` (a drop into a group or above or below a row, refusing a group into itself), `itemsUnder` and `patchBase` |
| `folder-ops.ts` | the Layers panel's folders, including `duplicateFolder` (v0.87.1) |
| `vector-paths.ts` | editable paths in a Vector drawing (`VecFrame.paths`): Bezier points with handles, their geometry (ported from FormPath) and point edits |
| `vector-path-ops.ts` | cutting, joining, fitting and converting paths: Scissors, Knife, Path Eraser, Join, Pencil, Smooth, Stroke and Fill to Path |
| `vector-path-keys.ts` | point animation: a path's keys (its points at frames of its drawing, with Linear, Smooth or Hold easing), their evaluation and edits |
| `vector-palette.ts` | a Vector drawing's palette (`VectorDoc.palette`, v0.89.0): `ensurePalette`, `addStyle`, `patchStyle`, `duplicateStyle`, `deleteStyle`, `moveStyle`, `linkItems`, `refsUsing`, `styleUse`, and `paletteAt`, the palette with the Palette lane's color keys laid over it at a frame |
| `vector-style-kinds.ts` | the registry of style kinds (`registerStyleKind`, `styleKind`, `styleKinds`): a kind gives `paint` (a color, a gradient or a repeating tile), `outline` (a brush line's shape) or `stamps` (shapes along a line), and its settings. A new kind is one call and nothing else |
| `vector-style-fills.ts`, `vector-style-brushes.ts`, `vector-style-stamps.ts` | the built-in kinds: the gradients and the checker, stripe, dot and noise tiles; tapered, rough, dashed, zigzag, wavy and calligraphic brushes; the stamps, and `artOf`, which copies a drawing's shapes into a drawing stamp. `vector-styles.ts` imports all three once |
| `vector-style-draw.ts`, `vector-style-svg.ts` | draw an item by its style on a canvas, and write it to SVG, from the same kind hooks, so the Stage, onion skins, PNG and video and the SVG export match |
| `steady.ts` | `steadyStep`, the Smooth and Rope steadying of a freehand line, used by the Vector Brush and the Board's pen (v0.89.0) |
| `board.ts` | the Board's panels and sketches, with `duplicatePanels` and `removePanels` |
| `time.ts` | frame rates and timecode |
| `events.ts` | a small typed emitter |

## Rules

- Every edit returns a new movie and shares what did not change. Nothing mutates.
- `Engine.run(label, fn, mergeKey)` applies an edit as one undo step. A repeated merge key folds a drag into one step.
- Playback is driven by a ticker the shell supplies. While sound plays, the audio clock is the ticker, so picture follows sound.
- History is saved inside the `.fmo`. Making a new edit after three or more undos saves an automatic recovery point.

## Keys

Distort is a projective map of the content's own rectangle. Warp is a Catmull-Rom surface through a 2x2 to 6x6 mesh of nodes. Both apply before move, scale and rotation. A lane made by this version or later covers the box of what its block draws over all its frames, kept on the lane (`bx`, `by`, `bw`, `bh`); the rest of the rectangle is drawn unbent. A lane without a box (an older movie's) covers the whole rectangle. The processor draws each triangle with its shared edges pushed out 0.75 px onto a scratch canvas in `copy` mode; since v0.96.0 each triangle samples the source over its grown outline mapped back (not only its own corners), so a squeezed triangle never writes a transparent strip over its neighbour. Bones uses the same drawing. Mesh lines (v0.97.0, lane options `lines`, a colour, and `lineCount`, 32 when absent) are stroked onto a copy of the flat picture with `source-atop` before it is bent, so they keep to the drawing and follow the bend; a lane with Mesh lines draws through the mesh even at rest.

The flat picture covers the movie's frame and, since v1.9.0, as much more as the content or its bend needs (`flatRect`, at most three frames on each side), so a picture larger than the frame is bent whole.

A Mesh (v1.9.0) keeps its net on the content (`Content.mesh`: points, rings, drawn edges) and its motion in a lane with up to four channels a point: `p3.x`, `p3.y`, `p3.r` (a turn in degrees) and `p3.s` (a size, 0 at rest). At a place in a triangle each corner says where the place would go if it were fixed to that corner, and the three answers are blended with the squares of their shares; a corner's own answer has the turn and stretch that best takes its neighbours to where they are, so a group of points turned together stays stiff. With `flat` it is a plain triangle mesh. A net that folds over itself is drawn in layers (`Quads.sheets` on the processor, blending on the graphics card). On a block whose bones share the picture the Mesh is a function applied to every point at rest before the bones take it (`meshFirst`), through skins, parts and the points of Vector shapes alike, not a second pass over the posed picture.

## The GPU compositor

The processor path is the reference and the fallback. The GPU path walks the tracks the same way, with all 26 blend modes and the live filters as shader passes; content drawn through Warp, Distort, layer groups, layer masks or row masks is rendered by the processor and uploaded as one picture. Auto mode turns the GPU on only when WebGL 2 exists, a probe frame matches the processor and a heavy frame is no slower. `?gpu=force` skips the speed test. The Performance page of Preferences has the switch.

## Keys

Each key lane has a kind (Move, Scale, Warp, Distort, Opacity, Blur, Sharpen, Noise, HSB, Lens blur, Volume, and on a Vector drawing Palette, its styles' colors). Easing of the span after a key is Linear, Ease in, Ease out, Ease in and out, or Hold, evaluated as a temporal Bezier. Perform mode records one key per frame, smooths the path with a zero-phase filter and thins it with Ramer-Douglas-Peucker.

## The voice routes (`/api/voice`)

`backend/app/routers/voice.py` is the router; the work is in two services. `backend/app/services/voice_runtime.py` is the built-in voice: it finds a Python 3.10 to 3.13, makes the voice's own runtime in the `runtime` folder under `voice` in the data folder, downloads the Kokoro model to `models` beside it with a SHA-256 check, and speaks through that runtime. `backend/app/services/voice_remote.py` is a voice app on this computer (loopback addresses only) and the online voice, with the keys in the system keyring. Both use only the standard library.

| Route | Does |
|---|---|
| `GET /status` | the three engines' state in one answer |
| `POST /builtin/setup`, `GET` and `DELETE /builtin/job`, `DELETE /builtin` | start, watch, cancel the one-time setup; remove the built-in voice |
| `GET /builtin/voices` | the built-in voice's voices |
| `PUT /local`, `POST /local/probe` | save the voice app's address, model and voice; ask it what it has |
| `PUT` and `DELETE /online/key`, `GET /online/voices` | keep or clear the online key; list its voices |
| `POST /speak` | speak `{engine, text, voice, language, speed, model}`; answers the sound's id, voice, seconds and cues |
| `GET` and `DELETE /audio/{id}` | the window fetches the spoken sound, then drops it |
| `GET /transcribe/status` | whether listening is ready: the runtime, the model (Whisper base) and any download |
| `POST /transcribe/setup`, `GET` and `DELETE /transcribe/job`, `DELETE /transcribe` | start, watch, cancel the one-time model download; remove the model |
| `POST /transcribe?language=` | the body is a 16 kHz mono 16-bit WAV; answers the language, the seconds and phrases `{start, end, text}` in seconds (up to 256 MB of body) |

The rule: the engine process never imports the Kokoro packages (`kokoro_onnx`, `numpy`, `onnxruntime`). They run in the voice's own runtime as a separate program, because the loader they use brings eSpeak NG under GPL terms, and importing them would put that into the frozen engine. The same rule holds for listening: `backend/app/services/voice_transcribe.py` runs Whisper base in the voice's own runtime (`voice_runtime.runtime_python()`), with the model in `whisper-base` under the voice folder's `listen`, so the engine process never imports `numpy` or `onnxruntime` for it either, and listening needs the built-in voice set up first.

## The scenes routes (`/api/scenes`)

`backend/app/routers/scenes.py` is the router and `backend/app/services/scenes.py` keeps the files: the person's own scenery, one `.fmo` each in the `Scenes` folder of the data folder. A scene is a small movie of the tracks the person ticked in Save as Scene, so the same reader opens it. It mirrors the Characters library: the same name cleaning, a check that the body is a zip, a poster picture beside the file and a delete that moves the file to Recently Deleted with the kind `scene` (a restore puts it back in `Scenes`). The interface side is `frontend/src/io/my-scenes.ts` (`scenesApi`, packing a scene from the open movie, and laying one behind a movie) and `frontend/src/app/features/my-scenes.ts` (the card and the Scenes tab).

| Route | Does |
|---|---|
| `GET /api/scenes` | the folder and the scenes, newest first, each with name, file, path, size and times |
| `GET /api/scenes/{name}` | the scene's `.fmo` bytes |
| `GET /api/scenes/{name}/poster` | the scene's picture; `?v=` is the modified time, so a changed scene is fetched again |
| `PUT /api/scenes/{name}` | write a scene from the body (a zip, up to the same limit as a character); answers its entry |
| `POST /api/scenes/{name}/rename` | `{to}`; 409 when that name is taken |
| `DELETE /api/scenes/{name}` | move the scene to Recently Deleted |

## Fields the movie file gains

`Track.color` (a colour label) and `Track.pinned` (kept in the Timeline whichever layer is active) are optional. A Vector drawing's `VecFrame.paths` is an optional list of editable paths: points of six numbers (the point, its in handle and its out handle, absolute), `closed`, a line colour and width, a fill and an opacity, and `keys` for point animation (a frame counted from the start of the drawing, a full set of points, and an easing). `frontend/src/engine/normalize.ts` drops points that are not numbers and keys whose point count differs from the path's.

Since v0.89.0 a Vector drawing may carry `VectorDoc.palette`: styles, each with a whole number `n` that names it for good (0 is None), a name, a color, an opacity, a `kind`, its settings `p`, a gradient `grad` (now with an optional focus `fx`, `fy`) and, for a drawing stamp, `art` and `artFrom` (the block and drawing it was copied from, for Refresh From Drawing; not a live link). Strokes and fills link with `style`, a path with `lineStyle` and `fillStyle`; each keeps its own color, which an older build, or a style that is gone, paints with. A style's color is keyed on a `palette` key lane with three channels per style (`s3R`, `s3G`, `s3B`, made on demand by `paletteSpec` in `keys.ts`). `normalize.ts` keeps a kind this build lacks (it paints as its color) and drops links that are not whole numbers. A layer folder's `color`, already in the file, is now set by Folder Color.

`Movie.sceneFx` is the list of scene effects (`id`, `kind`, `start` and `end` frame, `amount` from 0 to 1 as the strength, and a `seed` for the drawing) and `Movie.scenes` is the list of scenes (id, name, start frame; a scene runs to the next one's start). Both are optional, read back through `frontend/src/engine/normalize.ts`, and saved in the `.fmo` like any other field of the movie. A scene saved with Save as Scene keeps neither, and keeps its size, length, background, floor guide and the ticked tracks.
