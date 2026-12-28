# Troubleshooting

Real failure modes, taken from `CHANGELOG.md`, the HASHOUT logs and the manual's own Troubleshooting section, each with its fix or its state.

## Running from source

| Symptom | Cause and fix |
|---|---|
| The window says Engine offline | The engine saves and opens movies. Start with `./formmorpheus` (both servers), or check that port 9494 is free. `./formmorpheus doctor` checks the ports and installs. |
| The page asks for a window key | From source, `./formmorpheus` prints `formmorpheus window: open http://localhost:5194/#claim=...`. Open that address once; the one-time code gives the window its key. |
| `setup/api_contract_dump --check` fails locally | A local FastAPI that writes a different `ValidationError` schema. It fails on `main` too on such a machine; compare before blaming a change. |
| `setup/window_check` reports WebSocket 403s | A sandbox that refuses the recovery socket. The v0.87.1 and v0.88.0 checks saw the same 403s on unchanged v0.87.0. |
| An agent tab says a program is missing | Set its `FORMMORPHEUS_*_BIN` path (Claude Code, Codex, Cursor, Antigravity, Grok Build), or press Install in the terminal panel. |
| `./formmorpheus mcp` finds no engine | It looks at `FORMMORPHEUS_MCP_URL`, then `FORMMORPHEUS_PORT`, then 9494 and 9496, and starts one unless `FORMMORPHEUS_MCP_AUTOSTART=0`. Its log is `formmorpheus-engine.log` in the system's temporary folder. |

## In the app

| Symptom | Cause and fix |
|---|---|
| A video will not import | The window must decode it. On the desktop ffmpeg converts ProRes and some HEVC; otherwise convert to H.264 in MP4 or VP9 in WebM. |
| MP4 has no sound in QuickTime | The window had no AAC encoder, so the sound is Opus. Export MOV, or use a window with AAC. |
| ProRes or HEVC are greyed out | No ffmpeg. Preferences, Video Tools, Download ffmpeg, or install your own (`FORMMORPHEUS_FFMPEG`). Never on Android or the iPad. |
| A GIF is huge | Fewer colors, a smaller size or a lower frame rate in Export. |
| The picture lags after a loop turn | A full-length video can hold its last picture for about 3 frames. Known. |
| Lost changes | Edit, Restore Last Recovery Point, or reopen the movie: the undo history is in the `.fmo`. After a crash the next start offers the recovery copy. |
| A file manager on Android shows no movies | They are in the app's own folder, which Android hides from every other app. File, Share Movie File puts a copy where you like; no permission is needed. |
| Linux draws wrongly | Start with `FORMMORPHEUS_SAFE_GRAPHICS=1` or `2` for graphics drivers that misdraw. |
| Everything looks wrong after a setting | Preferences, General, Reset All Preferences. Movies and the library are kept. |

## Fixed recently (upgrade if you see these)

| Symptom | Fixed in |
|---|---|
| On Android, a cancelled save was called saved, and the theme and language were gone after a restart | v1.2.0 |
| On Android, `.fmo`, `.psd`, `.abr`, `.brush` and font files were greyed out in the file picker | v1.2.0 |
| Group and Group Picked in Objects made empty groups | v0.88.0 |
| Grouping picked strokes, fills or paths made them vanish from the Stage and Objects | v0.90.1 (a movie saved since opens with them back) |
| Dream showed no Stage, and the Build panel and the right column took each other's width | v0.90.1 |
| The base layer of a Vector drawing could not be hidden or locked | v0.88.0 |
| A repeated "1-10 Frames" row at the top of Objects | v0.88.0 |
| A pen or finger could not scroll the panels (no scrollbars to hold) | v0.88.0, drag bars |
| Fill (K) inside Line-tool shapes cut long diagonals across the corners (#99) | v0.87.1 |
| Fill with Large gaps did nothing in a thin area between two lines | v0.87.1 |
| Ctrl or Shift picks in the Layers panel did not pick those layers' blocks on the Stage | v0.87.1 |
| Add, Subtract, Clip, Merge, Blend and Weld were always grey on the main Stage | v0.87.1 (one picked Vector drawing; several drawings stay grey by design) |
| Done with nothing drawn left an empty drawing with a canvas-sized box that blocked picking | v0.87.1 |
| A value typed in Properties in Keyframe or Perform set the block's transform instead of a key | v0.87.0 |
| Mod+K did nothing in Draw and Paint and the next letters ran paint shortcuts | v0.87.0 |

## Known gaps

- The v0.88.0 Objects drag, the drag bars, the panel edges and the ruler pen slide were not tried on a pen or touch device, nor checked by eye under throttling.
- Android is an experimental build that no check runs on a device. FFmpeg exports, the built-in voice, terminals, Pen Link and the Save to folder chooser are not on Android.
- `docs/MANUAL.md`, and so the in-app Help, still describes the v0.87.0 Objects panel; [[Manual-Screen-and-Panels]] has v0.88.0.
- The shape bar cannot combine shapes across several separate Vector drawings; they would need to be merged into one drawing first.
- A character's picked part: Flip and Reset in the box menu, and Bones, still act on the whole character. Effects, Warp and Distort go on the part since v1.7.0.
- The outline of live text in a Vector drawing stretches with a block of unequal scales; other lines keep an even width since v1.7.0. Turn the text into paths (Create Outlines) for an even one.

Related: [[Development-Workflow]] · [[Getting-Started]] · [[Android]]
