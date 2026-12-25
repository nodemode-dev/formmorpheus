# Development workflow

How changes are made in FormMorpheus, what CI checks, and where the rules live. The code rules themselves are on [[Contributing]]; the branch model is in `.docs/BRANCHING.md`; releases are on [[Releasing]].

## Conventions

- **HASHOUT logs.** Source files carry no comments that explain decisions. The reasons, the removed code and the open questions live in the log beside the code: `frontend/HASHOUT_LOG.md`, `backend/HASHOUT_LOG.md`, `src-tauri/HASHOUT_LOG.md`, `android/HASHOUT_LOG.md` and `ios/HASHOUT_LOG.md`. Each entry names the files and symbols it refers to. Read the log before editing a layer, and add an entry with the change.
- **Surgical edits.** An existing file is changed one region at a time by hand. No patches, `sed`, codemods or scripted rewrites. New files are written whole.
- **Zero DOM flash.** UI is built once and patched in place; tokens only for color, spacing and z-index; inline SVG icons in `currentColor`.
- **Versions** are written with dots, `v0.88.0`, everywhere: tags, changelog headings, badges and file names.
- **Commits** follow Conventional Commits. nodemode-ai's own work is committed by `nodemode-ai <mackin@nodemode.ai>`; a contributor, and any chat or agent working for one, commits under the contributor's own name and GitHub email, and nobody else's commits are re-authored, re-signed, squashed or rebased. No attribution trailers and no "Generated with" lines. Dates and times in the changelog and logs are US Eastern.
- **Text.** No emoji and no em dash in code, docs or commit messages; `setup/lint_text` checks it, with the banned words in `setup/lint_text_banned.txt`.
- **No tests unless asked.** The unit tests in `frontend/tests/` and `backend/tests/` are kept and run; new tests are written only when the owner asks for them.

## Local checks

```shell
cd frontend && npx tsc --noEmit && npm run build && npm test
./formmorpheus lint
./formmorpheus test
./formmorpheus agents sync --check
backend/venv/bin/python setup/window_check
backend/venv/bin/python setup/api_contract_dump --check
python3 setup/api_contract_check
```

`./formmorpheus doctor` checks the toolchain, the installs and the ports first. Heavy builds on a shared machine go under `flock`.

## What CI runs

`.github/workflows/ci.yml` runs on every push and pull request:

| Job | What it checks |
|---|---|
| `frontend` | `npm ci`, `npx tsc --noEmit`, `npm run build` |
| `backend` | Installs `backend/requirements.txt`, imports `app.main`, compiles every module |
| `tauri` | `cargo check --locked` on Linux with WebKitGTK, with stand-ins for the built frontend and the frozen engine |
| `lint` | `python3 setup/lint_text` |
| `contract` | `setup/api_contract_dump --check` (the engine's routes match `docs/api-contract.json`) and `setup/api_contract_check` (the iPad engine's routes) |
| `window` | Builds the frontend and runs `setup/window_check`: the built page opens in headless Chrome, served by the engine, with no uncaught or console error |
| `tests` | `npm test` (the interface tests), `python -m pytest` (the engine tests) and `setup/notices.py --check` (the third-party notices cover what ships) |

`.github/workflows/wiki.yml` publishes `.docs/wiki` to the GitHub wiki after a push to `main` that touches it.

Known local differences: `setup/api_contract_dump --check` can fail on a machine whose FastAPI writes a different `ValidationError` schema, and `setup/window_check` shows WebSocket 403s in a sandbox that refuses the recovery socket. Compare with the same check on `main` before blaming a change.

## The skill pack

`.claude/skills/formmorpheus/` is the operating skill for agents working on FormMorpheus, with sub-skills for releasing, the `.fmo` format and engine, stage editing, key editing, vector objects, MCP tools, export, subtitles, AI voice, Android and the iPad build. `./formmorpheus agents sync` mirrors it to `.agents/skills/` and writes `agents/manifest.json`; `--check` fails when either is stale.

## Pull requests

Open a pull request into `main` from a `feat/`, `fix/`, `docs/` or `chore/` branch. The owner's `fpush` signs and pushes; merges are merge commits. Say in the body what was checked and what was not (for v0.88.0: not checked by eye under throttling, and not on a pen or touch device).

Related: [[Contributing]] · [[Releasing]] · [[Troubleshooting]]
