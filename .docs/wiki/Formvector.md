# formvector

formvector is the vector library FormMorpheus shares with FormPath and the other form apps: the vector document engine, the tools, their icons, option bars and strings, and the extras (Vector Brush, Magnet, Linked Palette with Custom Styles). The Vector studio edits a Vector drawing with it. Its source lives in formai-binaries (`formvector/`), and each release publishes `formvector-<version>.tar` (uncompressed, so its hash does not depend on a zlib) and `SHA256SUMS` on the tag `formvector-<version>`. FormMorpheus does not keep a copy in git. It pins one archive by hash and builds it with the window.

| File | What it does |
| --- | --- |
| `frontend/formvector.json` | The pin: `version`, `asset` (`formvector-<version>.tar`), `sha256`, and the record's other fields copied from formai-binaries |
| `setup/formvector.py` | Fetches the pinned archive, checks its sha256, unpacks it into `frontend/vendor/formvector/` |
| `frontend/vendor/formvector/` | The unpacked library, gitignored, with a `.formvector-sha256` stamp |
| `frontend/vite.config.ts`, `frontend/vitest.config.ts`, `frontend/tsconfig.json` | Resolve `@formai/vector` and `@formai/vector/<path>` into the vendor folder |
| `frontend/package.json` | `predev`, `prebuild`, `pretypecheck` and `pretest` run the script; `paper` 0.12.18 is the library's one dependency |

## Motion and effects (0.4.0)

Two parts of the library draw no vectors and can be used by any app of the suite without the rest. FormMorpheus runs on both since v1.0.5.

| Import | What it holds | What uses it here |
| --- | --- | --- |
| `@formai/vector/motion` | easing curves, the value of a keyed channel, the playback clock, the timeline's zoom and numbering | `engine/keys.ts`, `engine/types.ts`, `engine/engine.ts`, `ui/frames-grid.ts`, `ui/timeline.ts` |
| `@formai/vector/fx` | the effect registry, 21 effects (CPU maths and GPU passes) and the pixel filters | `engine/fx/`, `paint/filters.ts` |

`engine/fx/registry.ts` gives every effect a keyframe lane, `fx:<id>`. A new effect that other apps could use goes in the library; one that needs FormMorpheus's renderer, as Motion Blur does, stays in `engine/fx/`.

## Drawing aids (0.5.0)

The line, the erasing and the snap place shown while drawing, and Freehand selection, are the library's: `tools/live-stroke.ts`, `tools/snap-ends.ts`, `tools/loop.ts` and `extras/erase/live.ts`. FormMorpheus adds Auto Drawing. Before a press reaches the library, `ui/vec-studio/studio.ts` asks the tool's `continues(ctx, p)` whether the press goes on with work that is there, and adds a drawing only when it does not. A new tool that can go on with something needs that method.

## Brushes, shapes and loops (0.6.0)

- The Brushes and Brush Libraries panels, New Brush, Brush Options and New Style are the kit's. FormMorpheus gives `BrushLibraryMenu` a reader and writer for brush files (`io/vec-brush-file.ts`, a FormPath project with brushes only).
- `extras/fill/shapes.ts` tells which line and fill make one shape, from where they lie. The Selection tool picks both; nothing is grouped.
- `motion/keys` plays loops: a key's `loop` repeats the keys before it. `engine/key-loops.ts` sets, checks and writes them out, and code that reads keys of its own (the motion path, point keys) asks `loopAt`.

## Even lines (0.6.2)

A block may have unequal scales, a skew, or sit in a group that has. Its fills and pictures are stretched with it, its lines are not: `penFor(matrix)` in `engine/pen.ts` makes the pen from the way the drawing lies on the Stage, and the library's renderer and hit test take it. `engine/vector-render.ts` reads that matrix from the canvas, or gets it from `render.ts` (`flatSeen`) while a block is drawn flat for Warp, Distort or bones. The open Studio passes its block's matrix to `Engine.setShown`, and the library uses the same pen for its canvas and tools. `vectorBox` takes the block's own scale into account, so the selection box fits.

## Handles of a point (0.7.0)

A point's joint is Straight, Mirrored, Detached or Asymmetric (`jointOf` in `engine/joints.ts`). It is read from the point: `smooth` keeps its handles in one line, and `mirror` beside it keeps them equally long. The option bar's **Handles** row is the library's (`tools/joints.ts`), and `engine.setJoint` changes the picked points. `anchorUi` in `tools/util.ts` holds the sizes of points and handles; the Vector Studio sets its `scale` to 1.35 where the pointer is a finger.

## Fills, the Blob Brush and width points (0.9.0)

- A fill ends on the path its lines run along (`extras/fill/centre.ts`), not beside their ink, so the line covers its edge when the two are stretched. Fills in saved movies keep their old edge.
- The Vector Brush and the Blob Brush share one way of drawing: both are a `LineBrush` (`extras/vbrush/tool.ts`). A new brush gives its settings and what becomes of the finished line. The outline of a drawn line is marked `formvector.ink`, so it pairs with the fill inside it.
- `engine/width-outline.ts` draws a stroke with width points with the stroke's own caps and corners.

## How it installs

`npm run dev`, `npm run build`, `npm test` and `npm run typecheck` run `setup/formvector.py` first, so `./formmorpheus`, `setup/build_frontend`, `setup/build_android`, `setup/ios`, `./build_app` and a fresh clone need nothing extra. CI also runs it as a step in the frontend, window and tests jobs, before `npm ci`.

The script:

1. Reads the pin. A copy already unpacked from the same sha256 is left as it is and nothing is fetched.
2. Fetches `https://github.com/nodemode-dev/formai-binaries/releases/download/formvector-<version>/formvector-<version>.tar`, or reads the file `FORMVECTOR_ARCHIVE` names.
3. Checks the archive's sha256 against the pin. If they differ it says so, installs nothing and exits 1.
4. Unpacks the archive's one top folder, `formvector-<version>/`, into `frontend/vendor/formvector/`, replacing what was there.

`python3 setup/formvector.py --check` fetches nothing and exits 1 unless the unpacked copy matches the pin.

## Updating the pin

The window never downloads formvector: the build fetches the pinned archive and Vite compiles it into the app, so an installed FormMorpheus, desktop, Android or iPad, has the library it was tested with from the first launch and works offline. A new formvector reaches users only in a FormMorpheus release. FormMorpheus and FormPath each keep their own pin and move it on their own, so a formvector release that one app is not ready for does not hold the other back.

The pin moves only when someone moves it: a release carries the version `frontend/formvector.json` names, not the newest one in formai-binaries. `python3 setup/formvector_update.py` prints whether there is a newer one.

**From the Actions tab:** run the `formvector update` workflow (`.github/workflows/formvector-update.yml`). It has no schedule and never opens an issue. When formai-binaries has a newer `formvector-<version>` release, `setup/formvector_update.py --apply` downloads its archive, record and `SHA256SUMS` and goes on only when all three agree. It moves `frontend/formvector.json` and the version in `NOTICE.md` and `THIRD-PARTY-NOTICES.txt` (each of those lines must be there exactly once, or nothing is written), then the workflow runs the typecheck, build, unit tests and the notices check with the new library. It pushes the branch `formvector/update-<version>`, committed through the GitHub API so GitHub signs it, and opens the pull request `build(formvector): pin formvector <version>` with the result in its body when the organization lets Actions open pull requests. nodemode-dev does not ("Allow GitHub Actions to create and approve pull requests" is off for the organization), so the run's summary has the result and a link that opens the pull request with its title filled in. A pull request you open that way runs CI as usual; one the workflow opens does not until it is closed and reopened. If the checks failed, the pin on main stays where it was. On a machine whose network cannot reach api.github.com, `FORMVECTOR_RELEASES=<a saved answer of the releases API>` stands in for the listing; the assets are still downloaded and checked.

**By hand:**

1. In formai-binaries, the formvector release you want must be published: the tag `formvector-<version>` with its archive and `SHA256SUMS`. Its record is `formvector/records/formvector-<version>.json`.
2. Run `python3 setup/formvector_update.py --apply`, which does what the workflow does up to the build, or copy that record into `frontend/formvector.json` by hand. The `version`, `asset` and `sha256` must be the release's.
3. Run `python3 setup/formvector.py`. It must print `installed formvector <version>`. A sha256 mismatch means the pin and the archive disagree: check the release's `SHA256SUMS`, do not edit the hash to whatever was downloaded.
4. Change the formvector row's version in `NOTICE.md` and the `library: formvector` section in `THIRD-PARTY-NOTICES.txt`; `python3 setup/notices.py --check` fails until both match the pin.
5. Run `npx tsc --noEmit`, `npm test`, `npm run build` and `setup/window_check`, then open a Vector drawing in the window, play it and export it. A new formvector can change what the tools do; the formvector release notes say what.
6. Commit the pin with the code changes it needs, in one commit, for example `chore(deps): formvector <version>`.

## Before a release is tagged

To build against a formvector that is not published yet, pack it locally in a formai-binaries clone and point the script at the archive:

```bash
python3 formvector/pack.py                       # in formai-binaries; prints the archive path and its sha256
FORMVECTOR_ARCHIVE=/path/to/formvector-<version>.tar python3 setup/formvector.py
```

The pin must already hold that archive's sha256, so put it in `frontend/formvector.json` first. CI fetches from the release, so CI fails until the tag `formvector-<version>` is published with exactly that archive. A published formvector tag is never replaced; a changed library is a new version.

## Troubleshooting

- **`... is not published (404)`**: the tag is not on formai-binaries yet. Publish it, or use `FORMVECTOR_ARCHIVE` as above.
- **`sha256 mismatch`**: the archive is not the pinned one. Nothing was installed. Use the archive the release published, or fix the pin from the release's `SHA256SUMS`.
- **`Cannot find module '@formai/vector'`** in tsc, Vite or Vitest: the vendor folder is missing. Run `python3 setup/formvector.py`.
