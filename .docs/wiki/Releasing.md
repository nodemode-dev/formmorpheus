# Releasing

FormMorpheus builds nothing for release in its own repository. formcompiler (nodemode-dev/formcompiler) builds and drafts every release from its entry for FormMorpheus, and the download links on formai.tools point at what it publishes. This repository's job is to land a version bump on `main` with CI green. The `releasing` sub-skill (`.claude/skills/formmorpheus/sub-skills/releasing/SUB-SKILL.md`) is the checklist agents follow.

## The release flow

1. **The work.** Work branches land on `main` through pull requests, each merged with a merge commit, never squashed (`.docs/BRANCHING.md`). The build bundles the formvector that `frontend/formvector.json` pins; `python3 setup/formvector_update.py` prints whether formai-binaries has a newer one, and [[Formvector]] says how to move the pin.
2. **The release commit.** The last commit of a series is `chore(release): X.Y.Z`. It changes every version site at once, adds the CHANGELOG section and moves the HASHOUT log's version line. The code and its HASHOUT entries come in the commits before it.
3. **The pull request.** The owner's `fpush` (or `formpr`) signs the commits, pushes, opens the pull request and merges it with a merge commit when CI passes. The body is kept outside the tree until then.
4. **The build.** The owner runs `formai-build`. It offers FormMorpheus when the version on `main` is new and, once confirmed, creates or moves `compile_vX.Y.Z` to main's head and starts formcompiler. Nobody pushes a `compile_v*` branch by hand.
5. **The gate.** formcompiler reads the version from `src-tauri/tauri.conf.json`, checks it against the branch name, and waits for `ci.yml` to pass on that commit.
6. **The builds.** macOS arm64 and x64 (`./formmorpheus install`, then `./formmorpheus desktop build`), Linux x64 (`./formmorpheus desktop build --bundles deb,appimage,rpm`) and Windows x64 (`build_app.bat`), plus the experimental `android` extra, `setup/build_android "$FORMCOMPILER_VERSION"` (see [[Android]]). An experimental extra that fails does not block the release.
7. **Publish.** formcompiler drafts `formmorpheus-vX.Y.Z` on its release page; the owner reviews and publishes it, and formcompiler tags the built commit `vX.Y.Z`.

formcompiler holds the Apple and Windows signing identities and the Android release key (`FORMAI_ANDROID_*`); none of them live here.

## Version sites

The v0.87.1 release commit (`git show --stat ff74fca`) changed these, and v0.88.0 (`aa7365d`) changed the same set:

| File | What changes |
|---|---|
| `src-tauri/tauri.conf.json` | `version` (formcompiler and `setup/build_android` read it here) |
| `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` | The shell crate's version |
| `frontend/package.json`, `frontend/package-lock.json` | `version` (two fields in the lock) |
| `frontend/src/version.ts` | `VERSION`, which the launchers read |
| `backend/app/__init__.py` | `__version__` |
| `docs/api-contract.json` | `info.version`, written by `setup/api_contract_dump` |
| `ios/project.yml` | `MARKETING_VERSION` for the iPad app |
| `README.md` | The version badge and the `Status: Live - vX.Y.Z` badge |
| `CHANGELOG.md` | The release's section, `## X.Y.Z · YYYY-MM-DD`, dated in US Eastern time |
| `frontend/HASHOUT_LOG.md` | The "Current build version" line |

## The CHANGELOG

`CHANGELOG.md` at the root, newest first. Each section opens with one sentence for the person using the app, then Added, Fixed, Changed or the like. The reasons go in the HASHOUT log beside the code. v0.88.0 (2026-12-17) is "the second round from the FormAI Discord bug-report channel"; v0.87.1 (the same day) fixed the fill among Line-tool lines (#99) and the Layers panel and Frames bar.

## Before the release commit

- `cd frontend && npx tsc --noEmit` and `npm run build` are clean, and `npm test` passes.
- `./formmorpheus lint` reports 0 hits.
- `./formmorpheus agents sync --check` exits 0.
- `cd frontend && npm audit` finds nothing. `ci.yml` does not run it, so run it by hand; the v0.87.1 branch carries Vite 8.3.8 for GHSA-p4f5-76q4-ffq7.

## The iPad

The iPad app is not built by formcompiler. `./formmorpheus ios` builds it on a Mac with Xcode; `docs/ios/BUILD.md`, `docs/ios/TESTFLIGHT.md` and `docs/ios/APP_STORE.md` have the steps.

Related: [[Development-Workflow]] · [[Desktop]] · [[Android]]
