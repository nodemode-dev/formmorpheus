# Architecture

```
formmorpheus/
├── frontend/              the interface (vanilla TS + Vite)
│   └── src/
│       ├── engine/        movie model, ops, history, keys, renderer (no DOM)
│       ├── paint/         brushes, strokes, layers, fill, select, transform, filters (no DOM)
│       ├── ui/            Stage, Timeline, Draw & Paint, popovers, the shell, Help
│       ├── media/         video decoding, audio clock, importers
│       ├── export/        rendering and encoding
│       ├── io/            engine client, .fmo format, recovery
│       ├── app/app.ts     commands, menus, keys, save and open
│       └── styles/        tokens and stylesheets
├── backend/               the engine service (FastAPI)
├── src-tauri/             the desktop shell (Tauri 2)
├── android/               the Android shell (Kotlin, Chaquopy, WebView)
├── ios/                   the iPad shell (Swift, engine bridge, Pencil)
├── agents/manifest.json   the MCP tool list and dock contract, written by ./formmorpheus agents sync
├── setup/                 scripts behind ./formmorpheus
└── docs/MANUAL.md         the user manual, also the in-app Help
```

## Top-level folders

| Folder | What lives there |
|---|---|
| `frontend/` | The window: `frontend/src/engine/` (movie model, ops, history, renderer, no DOM), `frontend/src/paint/` (the paint core), `frontend/src/ui/` (Stage, Timeline, panels, dialogs), `frontend/src/app/` (commands, menus, features), `frontend/src/io/` (engine client, `.fmo`, importers), `frontend/src/media/`, `frontend/src/export/`, `frontend/src/dock/` (the shared terminal dock), `frontend/src/platform/` (desktop, Android and iPad adapters) |
| `backend/` | The engine: `backend/app/routers/` (HTTP and MCP routes), `backend/app/services/` (movies, ffmpeg, voice, agents, terminal, Comfy), `backend/app/core/` (keys, guard, page policy, startup), `backend/formmorpheus_engine.py` (the frozen desktop entry), `backend/formmorpheus_android.py` (the Android entry) |
| `src-tauri/` | The desktop shell; see [[Desktop]] |
| `android/` | The Android shell; see [[Android]] |
| `ios/` | The iPad app: `ios/App/`, `ios/Engine/` (the engine routes in Swift), `ios/Pencil/`, `ios/Export/`; built with `./formmorpheus ios` |
| `setup/` | Install, boot, build, freeze, lint, contract, notices, agents and Android scripts |
| `docs/` | `docs/MANUAL.md`, `docs/api-contract.json`, `docs/ios/`, pictures |
| `.claude/skills/formmorpheus/` | The agent skill pack, mirrored to `.agents/skills/` |

## Three programs

1. **The interface** runs in a browser or the Tauri webview. It holds the movie in memory, edits it, draws it and encodes most exports.
2. **The engine** is a small local FastAPI service. It keeps the movie library on disk, the kept exports, Recently Deleted and crash recovery copies, and it runs ffmpeg for the formats a browser cannot encode. It also serves MCP at `/mcp` for agents.
3. **The desktop shell** opens the window, starts the engine as a sidecar, shows the splash and reveals the window without a white frame.

On Android the shell is Kotlin: Chaquopy runs the same engine inside the app and a WebView shows the same window ([[Android]]). On the iPad a Swift shell serves the engine's routes itself, checked against `docs/api-contract.json` by `setup/api_contract_check`.

## How an action flows

1. A click, key or menu item runs a command from the one command table in `frontend/src/app/app.ts` (features add theirs through `frontend/src/app/feature-kit.ts`).
2. The command calls a pure op in `frontend/src/engine/`, which returns a new movie; history keeps the old one, so it is one undo step.
3. The window patches the Stage, the Timeline and the panels in place from the new movie.
4. Saving sends the `.fmo` to the engine (`frontend/src/io/api.ts` to `backend/app/routers/library.py`), which writes it to the library with the undo history.
5. An export is encoded in the window; ProRes and HEVC go to the engine's ffmpeg job. On Android the finished file goes to the outbox and out through ACTION_CREATE_DOCUMENT.
6. An agent's call arrives at `/mcp` (`backend/app/routers/mcp.py`). Reads answer from the engine; a change that needs the window is queued for the open window (`frontend/src/app/agent-bridge.ts`), which asks the person when the Outside agents setting says so and runs the same commands.

## The split that matters

The movie model and the paint core are pure code with no DOM, so they could run in a worker or in another shell. Everything that touches the page lives in `frontend/src/ui/`. The `app.ts` file wires the two with one command table that feeds the menus, the buttons, the key bindings and command search.

## The window

The window is a Stage over a Timeline. The Build panel (`frontend/src/ui/build-panel.ts`) is a column docked beside the Stage in the same grid, not over it, with seven tabs in two rows: Characters, Actions, Scenes, Props, Effects, Create and Camera. Features add their own sections to a tab through `kit.buildSection(tab, node, patch)` (`frontend/src/app/feature-kit.ts`): the character views, my scenes, props, scene effects, camera moves and depth each live in `frontend/src/app/features/` or beside it. A scene strip (`frontend/src/ui/scene-strip.ts`) sits above the Timeline in the same host. The Build panel shows only while a movie is open in the editor, keeps its open state and tab in `localStorage`, and runs commands through the same registry as the menus. Compose, Perform and Keyframe are a segmented switch (`.fm-modes`) in the Timeline's top row, and its Preview button runs the full-screen preview from the first frame.

The Dream, Frames and Board arrangements are one window rearranged by `frontend/src/app/features/interfaces.ts`. Frames adds `frontend/src/ui/frames-dock.ts` (the frame grid, the right column's Properties, Objects and Library, the shape bar) and `frontend/src/ui/layers-tree.ts` (the Layers panel). v0.88.0 added three small modules there: `frontend/src/ui/panel-sizer.ts` (the inner-edge sizer of the right column and the Build panel, its width kept, a double-click resets), `frontend/src/ui/drag-bar.ts` (thin bars that drag and page, standing in for the native scrollbars the app hides, on the Timeline, the frame grid, Layers and the right column's panes) and `frontend/src/ui/vector-objects-state.ts` (which object layers and groups are folded, per drawing). The Objects panel's grouping and drag rules are pure functions in `frontend/src/engine/vector-objects.ts` (`groupPick`, `placeObj`, `itemsUnder`, `patchBase`); see [[Engine]].

v0.89.0 added these to the window:

| Module | What it does |
|---|---|
| `frontend/src/ui/vec-studio/paint-pop.ts` | the Swatches and Color, and Stroke, pop-ups opened from the Vector Studio's Properties panel |
| `frontend/src/ui/vector-dock.ts` | the open Vector drawing's docked panel column: folds, width (through `panel-sizer.ts`), shown or hidden, and a drag bar |
| `frontend/src/ui/vector-palette-panel.ts` | the Palette panel: numbered style swatches, made once per style number and patched in place, the swatch menu, Delete Style's choices |
| `frontend/src/ui/vector-style-panel.ts` | the Style panel: the picked style's name, color, opacity, color key, kind tiles from the style-kind registry, each kind's settings, the stop bar, and Take Shapes From a Drawing and Refresh From Drawing for a drawing stamp |
| `frontend/src/ui/vector-grad-editor.ts` | the gradient stop bar of the Style and Stroke panels |
| `frontend/src/ui/vector-objects-panel.ts` | the dock's Objects panel (layers and groups with eye and lock) |
| `frontend/src/ui/vector-style-thumb.ts`, `frontend/src/ui/vector-color-field.ts` | a style drawn as a swatch; a color field that is the app's own swatch |
| `frontend/src/ui/colour/` | the color picker ported from FormVis: `picker.ts` (the one card: Wheel, Field, Sliders, alpha, hex, eyedropper, recent and saved colors), `views.ts` (the wheel, field, strip and slider drawing), `maths.ts` (HSB, RGB and Lab), `store.ts` (what it keeps in `localStorage`), `swatch.ts` (`colourSwatch` and `swatchInPlace`, the button every color field uses) |
| `frontend/src/ui/folder-fold.ts` | which layer folders are folded, shared by the Layers panel, Channels and the Sequencer, and the hook that opens the folder menu |

The Vector editor (`frontend/src/ui/vector-editor.ts`) holds the current line and fill styles, applies a style to the pick, draws the gradient handles on the Stage (moved off the transform box's handles where they meet), and steadies the Vector Brush through `frontend/src/engine/steady.ts`, the same step the Board's pen uses (`frontend/src/ui/board-view.ts`).

## Data

A movie is a plain object: tracks, each holding content blocks, each with a transform, options, keys and for flipbooks and drawings their layers. Pictures, sound and fonts are assets referenced by id and kept as blobs beside the movie. Every edit is a pure function from movie to movie, so history is a list of movies that share structure.

## UI rules

One build, then patch: UI is made once from a template and updated by toggling classes and setting text. Colors, spacing and z-index come from tokens. Icons are inline SVG in `currentColor`.
