# formvector

formvector is the vector library FormMorpheus shares with FormPath and the other form apps: the vector document engine, the tools, their icons, option bars and strings, and the extras (Vector Brush, Magnet, Linked Palette with Custom Styles). The Vector studio edits a Vector drawing with it. Its source lives in formai-binaries (`formvector/`), and each release publishes `formvector-<version>.tar` (uncompressed, so its hash does not depend on a zlib) and `SHA256SUMS` on the tag `formvector-<version>`. FormMorpheus does not keep a copy in git. It pins one archive by hash and builds it with the window.

| File | What it does |
| --- | --- |
| `frontend/formvector.json` | The pin: `version`, `asset` (`formvector-<version>.tar`), `sha256`, and the record's other fields copied from formai-binaries |
| `setup/formvector.py` | Fetches the pinned archive, checks its sha256, unpacks it into `frontend/vendor/formvector/` |
| `frontend/vendor/formvector/` | The unpacked library, gitignored, with a `.formvector-sha256` stamp |
| `frontend/vite.config.ts`, `frontend/vitest.config.ts`, `frontend/tsconfig.json` | Resolve `@formai/vector` and `@formai/vector/<path>` into the vendor folder |
| `frontend/package.json` | `predev`, `prebuild`, `pretypecheck` and `pretest` run the script; `paper` 0.12.18 is the library's one dependency |

## How it installs

`npm run dev`, `npm run build`, `npm test` and `npm run typecheck` run `setup/formvector.py` first, so `./formmorpheus`, `setup/build_frontend`, `setup/build_android`, `setup/ios`, `./build_app` and a fresh clone need nothing extra. CI also runs it as a step in the frontend, window and tests jobs, before `npm ci`.

The script:

1. Reads the pin. A copy already unpacked from the same sha256 is left as it is and nothing is fetched.
2. Fetches `https://github.com/nodemode-dev/formai-binaries/releases/download/formvector-<version>/formvector-<version>.tar`, or reads the file `FORMVECTOR_ARCHIVE` names.
3. Checks the archive's sha256 against the pin. If they differ it says so, installs nothing and exits 1.
4. Unpacks the archive's one top folder, `formvector-<version>/`, into `frontend/vendor/formvector/`, replacing what was there.

`python3 setup/formvector.py --check` fetches nothing and exits 1 unless the unpacked copy matches the pin.

## Updating the pin

1. In formai-binaries, the formvector release you want must be published: the tag `formvector-<version>` with its archive and `SHA256SUMS`. Its record is `formvector/records/formvector-<version>.json`.
2. Copy that record into `frontend/formvector.json` by hand. The `version`, `asset` and `sha256` must be the release's.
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
