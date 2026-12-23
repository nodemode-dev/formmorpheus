# HASHOUT_LOG · src-tauri · formmorpheus

Living log for the desktop shell (Tauri 2). Source stays comment-free; rationale lives here. The splash and reveal reproduce the owner's formvis splash and boot map exactly.

Current build version: v0.23.2
Last updated: 2026-11-22 · the release builds for macOS and Linux finish

---

## v1.0.8 · closing the window asks while a take is recorded

- refers-to: src/close_guard.rs (new, FormWav's with this app's event, and FormCut's ask and quit) :: QUIT, ASK_LIMIT, CloseGuard, close_guard, on_event, quit; src/main.rs :: mod close_guard, manage(CloseGuard), on_window_event, invoke_handler, run (MenuEvent); build.rs :: APP_COMMANDS; capabilities/default.json :: allow-close-guard; ../frontend/src/ui/close-guard.ts
- kind: decision
- logged: 2026-12-23

- **Why in the shell:** the close button, Alt F4 and the window manager do not run the page's `beforeunload`. The page arms the guard with "ready" once it listens. A close request is then held, the page hears `formmorpheus://close-requested`, asks while a take is recorded or first writes one that has just ended, and answers "close" or "stay".
- **It can never trap the window:** a page that did not arm it closes at once, and a second request more than 8 seconds after an unanswered one closes too.
- **"ask"** brings the window forward: closed from the taskbar while it is minimized, it would otherwise ask where nobody sees it.
- **Quit on macOS:** the system's Quit item ends the app without a close request, so the page puts an item with the id `app-quit` in its place. `quit` closes the main window, the app's last one, once the page can be asked, and exits at once before that.
- **The window's place** is still written on the first request, before the guard holds it, and the engine is still stopped on exit.
- **Not run:** a real window, on any system. `cargo check` passes on Linux.

## v0.99.0 · the window's own storage is kept on disk

- refers-to: src/window_store.rs (new, FormCel's) :: script, window_store_set; src/main.rs :: build_main, invoke_handler; build.rs :: APP_COMMANDS; capabilities/default.json :: allow-window-store-set
- kind: decision
- logged: 2026-12-21

- **Why:** a web view keeps localStorage per address, port included. The engine takes 9496 when it is free and another port when it is not, and on another port the theme, the panel widths and every other choice of the window were gone. The shell keeps a copy in `window-store.json` in the app's config folder and puts it back before any page script runs, so the first paint is right too. It covers only the main window's own address. No key or token is in that storage; keys are in the system's keychain or the sealed file.

## v0.81.0 · the window's own titlebar decided when the window is built

- refers-to: src/titlebar.rs (new) :: FILE, desktop_titlebar, decorated, script, titlebar_get, titlebar_set; src/main.rs :: mod titlebar, build_main (initialization_script, decorations), invoke_handler; build.rs :: APP_COMMANDS; capabilities/default.json :: allow-titlebar-get, allow-titlebar-set, core:window:allow-start-resize-dragging
- kind: decision
- logged: 2026-12-15

- **Why in the shell:** the window is built undecorated on Windows and Linux, and with the desktop's frame only on Linux when `titlebar.json` in the config folder says `{"desktop": true}`. The choice reaches the page as `window.__FORMMORPHEUS_TITLEBAR` before any script runs, so the boot script in `index.html` marks the page before the first paint and the window buttons never appear late. Changing the Linux setting writes the file and sets the decorations of the open window at once.
- **macOS:** unchanged frame (overlay title bar, traffic lights); the page draws no menus there.

## v0.50.0 · the interface scale is the web view's page zoom

- refers-to: src/ui_scale.rs (new, the family's file) :: FILE, saved, apply, ui_scale_get, ui_scale_set; src/main.rs :: mod ui_scale, invoke_handler, on_page_load; build.rs :: APP_COMMANDS; capabilities/default.json :: allow-ui-scale-get, allow-ui-scale-set, core:webview:allow-set-webview-zoom
- kind: decision
- logged: 2026-12-11

- **Why the shell:** page zoom keeps text sharp and leaves each monitor's own system scaling on top of it, and a value the shell applies in `on_page_load` is there before the page paints, on every reload. The value lives in `ui-scale.json` in the config folder, clamped to 50% to 200%.
- **The splash is left alone:** the builder-wide `on_page_load` skips the `splash` window, whose fixed 360 by 200 size would clip a zoomed page. The main window's own `on_page_load` (traffic lights) is unchanged.

## v0.50.0 · the AppImage adds itself to the applications menu

- refers-to: src/desktop_entry.rs (new, the family's file) :: Spec, Outcome, DesktopEntry, Status, sync, status, set_enabled; src/main.rs :: DESKTOP, desktop_entry_status, desktop_entry_set (Linux and the other systems), manage(DesktopEntry), setup; build.rs :: APP_COMMANDS; capabilities/default.json
- kind: decision
- logged: 2026-12-11

- **What:** an AppImage is one file the person keeps anywhere, and nothing put it in the desktop's applications menu. In `setup`, which runs after `use_system_wayland` has restarted the program when it needed to, `desktop_entry::sync` writes `~/.local/share/applications/ai.nodemode.formmorpheus.desktop` (Exec and TryExec the AppImage's path, quoted; Icon and StartupWMClass; categories Graphics, 2DGraphics, AudioVideo and Video) and copies the bundled hicolor icons beside it, only inside an AppImage (`APPIMAGE` set) and only while the person has not turned it off (`desktop-entry-off` in the config folder). It rewrites the entry when the AppImage moved. deb and rpm carry their own entry and never reach this.
- **The window's questions:** `desktop_entry_status` answers the outcome of this start (added, updated, kept, off, failed, none), whether this is an AppImage, whether it is on, and the entry's path; `desktop_entry_set(on)` removes the entry and icons and writes the off file, or removes the off file and syncs again. On macOS and Windows the same two commands answer `{ "outcome": "none", "appimage": false, "enabled": false, "path": "" }`, so the window needs no system test. Both are app commands in `build.rs` and allowed in the capability the page is granted.
- **Not run:** a real AppImage on a desktop; cargo check passes on Linux.

## v0.50.0 · the AppImage uses the system's Wayland libraries

- refers-to: src/system_wayland.rs (new, the family's file from FormVis 2.10.1) :: LIBRARIES, system_dirs, fits, preloaded, use_system_wayland; src/main.rs :: mod system_wayland, main
- kind: fix
- logged: 2026-12-11

- **What failed:** in the family's AppImages the bundled libwayland copies, built on the CI machine, shadow the system's. Mesa's EGL driver loads libwayland-client on X11 too and on a newer system needs the newer copy, so WebKitGTK stopped at start with "Could not create default EGL display: EGL_BAD_PARAMETER".
- **Now:** `main()` calls `system_wayland::use_system_wayland()` first on Linux, before `linux_graphics` and anything else. Inside an AppImage (`APPDIR` set) whose `usr/lib` carries one of the four libwayland files, it finds the system's copy for this processor and starts the program again (`exec`, same arguments) with those copies in `LD_PRELOAD`; the web view's processes inherit it. Nothing happens outside an AppImage, so deb, rpm and Flatpak are as before. `FORMMORPHEUS_BUNDLED_WAYLAND=1` keeps the bundled copies. If the new start fails it says so on stderr and goes on as before.
- The file is the family's copy with this app's opt-out name and message prefix; the environment the restart carries is the one the person started with, so `linux_graphics` still sets its variables after it.
- **Not run:** a real Wayland desktop.

## v0.50.0 · the Windows installer stops a running engine first

- refers-to: windows/hooks.nsh (new) :: NSIS_HOOK_PREINSTALL, NSIS_HOOK_PREUNINSTALL; tauri.conf.json :: bundle.windows.nsis.installerHooks
- kind: fix
- logged: 2026-12-11

- **What failed:** installing a new version (or uninstalling) while FormMorpheus or a leftover engine was running stopped on a file in use, `engine/formmorpheus-engine.exe` or one of its libraries, with a stray error from the installer.
- **Now:** both hooks run `"$SYSDIR\taskkill.exe" /F /T /IM formmorpheus-engine.exe` through `nsExec` (no console window), drop its exit code (`Pop $0`, nothing to stop is not an error) and wait 800 ms for Windows to let go of the files. `/T` ends what the engine started too (ffmpeg, the voice runtime). The full path to taskkill means no PATH lookup. The app's own window process is the installer's to close as before.
- **Not changed:** the WiX (.msi) installer, which has no such hook in Tauri's config, and the portable Windows zip, which the person unpacks; the release settings stay as they were.
- **Seen:** the JSON parses and the hook names are the ones Tauri 2's NSIS template calls. Not run: a Windows install.

## after v0.40.0 · the window check starts the browser again when it does not answer, and says why

- refers-to: ../setup/window_check (`Pipe.__init__`, `Pipe.why`, `Pipe.call`, `main`)
- kind: fix
- logged: 2026-12-08

- **What failed:** on the 0.40.0 pull request the CI window job stopped at `Target.createTarget: no answer`, before any page was opened. The browser never answered on its pipe. The same check passed three times out of three here on that branch (Chrome 158), so the cause was the runner's browser start, not the app.
- **Now:**
  - The check asks `Browser.getVersion` first, waiting 30 s, and starts the browser up to three times, each with a fresh profile, before it gives up.
  - A call stops waiting as soon as the browser process has exited.
  - Every "no answer" now carries the browser's exit code and the last 15 lines of its stderr, which is kept in the profile folder rather than thrown away, so the next failure names its cause.
- **Also:**
  - `--disable-dev-shm-usage` is passed.
  - The pipe ends are copied above fd 10 before being placed at 3 and 4, so a pipe that already sits on 3 or 4 cannot be overwritten by the other.
- **Checked here:** two normal runs pass. With a stand-in browser that exits with 7, the check makes three tries, prints the stand-in's message each time, and exits 1.

## unreleased · the licence files ship in every installer

- refers-to: tauri.conf.json :: bundle.resources
- kind: decision
- logged: 2026-11-29

- `bundle.resources` now carries `LICENSE`, `NOTICE.md` and `THIRD-PARTY-NOTICES.txt` from the repository root into every bundle. `tauri.macos.conf.json` and `tauri.windows.conf.json` set `resources` to the engine folder; Tauri merges a platform file into this one as a JSON merge patch, so both maps are kept.

## v0.23.2 · the release builds for macOS and Linux finish

- refers-to: ../build_app (the Linux AppImage plug-in step); ../setup/freeze_backend :: plain_framework_libraries, sign_engine (new, macOS only)
- kind: decision
- logged: v0.23.2 · 2026-11-22

- **Fault, Linux (formcompiler's release run for 0.23.1, linux-x64):** the build stopped with exit 1 right after "sidecar ready", with no message. formcompiler installs the app's `linux_packages` with `--no-install-recommends`, and that list names gstreamer1.0-plugins-base and -good but not gstreamer1.0-gl. `dpkg -L gstreamer1.0-gl` failed inside a pipeline under `set -euo pipefail`, and the script ended there.
- **Now, Linux:** each of the four packages is checked with `dpkg-query -W -f='${Status}'` first; one that is not installed is named in the log and skipped, and a package with no plug-in files no longer fails the step. The build stops only when no plug-in at all was found. Seen here: a full `./formmorpheus desktop build --bundles deb,appimage` from a fresh clone on Ubuntu 24.04, with a stand-in `dpkg-query` that reports gstreamer1.0-gl as not installed, the way the build machine has it.
- **Also Linux: two sinks left out.** Reading the AppImage this build made showed S-Lang and GPM (both GPL-2.0-or-later) and ncurses inside it, pulled in only by `libgstaasink.so` and `libgstcacasink.so` from the good set, which draw video as text in a terminal. `build_app` removes those two files from the plug-in folder; the rebuilt AppImage (103 plug-ins) has none of those libraries, started under a virtual display, showed Home with the three example movies, and its engine ended when the app closed.
- **Still open, Linux:** the AppImage carries `libjbig.so.0` (JBIG-KIT, GPL-2.0-or-later). The AppImage tool's GTK step copies every GDK image loader, the TIFF loader links libtiff, and Ubuntu's libtiff links JBIG-KIT. Tauri gives no hook between that step and the packing, so removing it needs formcompiler (a `post_build` step that repacks) or a build machine whose libtiff is built without JBIG. The deb and rpm bundle no libraries and are not affected. It was in the 0.18.x AppImages too.
- **Fault, macOS (the same run, macos-arm64 and macos-x64):** the app was built and signed, then Apple's notary answered `Invalid`, "The signature of the binary is invalid", for `FormMorpheus.app/Contents/Resources/engine/_internal/Python.framework/Versions/3.12/Python`, on both architectures. No release was made.
- **Cause:** the build machine's Python is a framework build, so PyInstaller puts the library at `_internal/Python.framework/Versions/3.12/Python` and makes `_internal/Python` a link to it. The app bundle carries the engine's links as plain files, so the library sits in two places, and a signature bound to the framework does not hold for the plain copy, nor a plain one inside the framework. FormTools met exactly this (its 0.8.0, then 0.9.0, the same notary sentence at the same path) and fixed it in 0.9.1, which was released for macOS with notarization on; FormTools has since released up to 0.13.0 for macOS, Windows and Linux.
- **Now, macOS:** FormTools' two functions, taken as they are (Apache-2.0, the same owner) with this repository's names. `plain_framework_libraries` turns a link outside a framework that points at a Mach-O inside a `*.framework/` folder of the engine into the file itself, removes its old signature and deletes that framework folder; the engine then holds the library once, as `_internal/Python`, the file PyInstaller's program loads. `sign_engine` signs every Mach-O file, deepest first, with the Developer ID, a timestamp, the hardened runtime and `entitlements.plist`, except a file PyInstaller already signed that way (and the engine program only when it carries `disable-library-validation`). It then checks every file where it sits and every link as the plain copy the bundle makes, and stops the build, before the long Rust compile and the upload to Apple, if one would not hold. `--selfcheck` runs afterwards on the very layout the app carries.
- **One change from FormTools:** a build without `APPLE_SIGNING_IDENTITY` also gets the plain layout, with the library signed ad hoc, so a local Mac build loads the same files a release does. FormTools leaves unsigned builds as PyInstaller made them.
- **Checked here:** `bash -n`, and both functions run against stand-in engine folders with stub `codesign` and `file` in which a signature holds only in the kind of place it was made for (bound to a framework, or plain). The folder as 0.23.1 shipped it leaves `_internal/Python` invalid as the bundle's plain copy; after `sign_engine` there is no framework folder, `_internal/Python` is a file signed for where it sits, an ordinary library link stays a link, and every Mach-O holds where it sits and as a plain copy; an unsigned run leaves the plain layout signed ad hoc; a framework nothing links to stops the build with its sentence. Not run: a Mac, the real `codesign`, Apple's notary. The next formcompiler run is the test (TEST_PLAN 8.1).

## v0.23.1 · what ships, said plainly, and two checks for CI

- refers-to: ../build_app (the Linux AppImage branch); ../setup/freeze_backend and freeze_backend.bat (--exclude-module readline); tauri.conf.json (longDescription, copyright, publisher, fileAssociations); Cargo.toml (description, authors); entitlements.plist (comment); src/folder.rs (message); ../setup/window_check; ../setup/api_contract_dump; ../.github/workflows/ci.yml (contract and window jobs)
- kind: decision
- logged: v0.23.1 · 2026-11-22

- **The AppImage carries only LGPL GStreamer plug-ins.** Tauri's `bundleMediaFramework` runs linuxdeploy's GStreamer plug-in, which copies every file in the build machine's `gstreamer-1.0` folder, with no exclusions. Installing the webkit2gtk development packages with their recommendations brings in the bad plug-ins and gstreamer1.0-libav, and on Ubuntu those include plug-ins built on GPL libraries (faad, dtsdec, the FFmpeg the distribution builds with GPL parts). `build_app` now points `GSTREAMER_PLUGINS_DIR` at a temporary folder holding only the plug-ins of libgstreamer1.0-0, gstreamer1.0-plugins-base, gstreamer1.0-plugins-good and gstreamer1.0-gl (106 files on Ubuntu 24.04), unless the caller set the variable; without dpkg it stops and asks for one. This follows formcompiler's own choice for the media apps (base and good only, its log v0.6.1), and makes it hold whatever else the runner has installed.
- **The frozen engine leaves GNU Readline out.** The Linux freeze listed `libreadline.so.8` (GPL-3.0) and `libtinfo`, pulled in by the standard library's `readline` module, which nothing in the engine imports. `--exclude-module readline` removes both; the engine's self check passes and the remaining native libraries are the ones NOTICE lists.
- **Names.** The bundle's description, copyright and publisher say FormMorpheus and NodeAgentc, Inc.; the file type is "FormMorpheus Movie". The entitlements comment no longer cites another app's version. The Home, title bar and About wordmarks stay lower case, as the family writes its wordmarks.
- **The window check** (`setup/window_check`) is the one browser check CI runs: the engine on a free loopback port with an empty data folder and the built page, headless Chrome or Chromium driven over `--remote-debugging-pipe` (no debugging port is opened), 15 seconds, then it fails if the app did not draw its window or if the browser reported an uncaught error, a console error or a policy refusal. Dumping the DOM from the command line did not work: the page's long polls keep virtual time from advancing, and without virtual time the DOM is read before the app has drawn. Seen here: it passes on the built page and fails on a page with an injected console error, a thrown error and an image from another origin.
- **The contract dump** (`setup/api_contract_dump`) writes `docs/api-contract.json` from `app.openapi()` and the engine's socket routes, one path and one schema per line, so a diff shows exactly what changed; `--check` fails CI when the file is stale. Socket routes are found by walking FastAPI 0.141's included routers (`original_router`, `include_context.prefix`). The contract check now counts the window key routes and `/mcp` as desktop only.

## v0.19.0 · the engine starts and leaves the family way

- refers-to: src/main.rs :: setup, kill_backend, engine_failed, engine_lost, data_given, build_main; src/engine_start.rs; src/win_job.rs; src/reveal.rs :: BUILD_VISIBLE, app_ready, set_seen; Cargo.toml (windows-sys features); tauri.windows.conf.json
- kind: decision
- logged: v0.19.0 · 2026-11-22

Taken from FormDeck 0.46.3 and FormTools (both Apache-2.0): `win_job.rs` as it is, `engine_start.rs` with this app's names and data folder, and the start loop in `main.rs`.

- **A failed start says why.** The start used two `expect` calls, and the release profile aborts on panic, so a missing or unstartable engine closed the app with nothing on screen. Every way a start can fail is now an `engine_start::Failure` (program missing, could not be started, stopped with a code, no address within 90 seconds, window could not be built). `engine_failed` hides the splash, shows a native error dialog with the sentence for that failure, the engine's last 12 lines and the path of its log, then closes. Exit code 2 from the engine means another engine holds the data folder and has its own sentence. 90 seconds is what every Form app waits.
- **A later engine death is noticed.** The loop used to stop reading at the port line, so an engine that died afterwards left a dead window. It now keeps reading after the window is built; `Terminated` (or the channel ending) calls `engine_lost`, which shows "FormMorpheus has to close: its engine stopped" with the last lines and exits. `engine_lost` does nothing when the `Backend` slot is already empty, which is the case when the app itself is quitting and has taken the child to stop it.
- **Windows: the engine leaves with the shell.** The engine's process is put in a job object with kill-on-close (`win_job::hold_pid`), so ending the shell in Task Manager ends the engine too, and `kill_backend` ends the job before `child.kill()`. The engine is also now a folder build with no console (below), which is one process, not PyInstaller's two.
- **The engine knows its shell.** `FORMMORPHEUS_SHELL_PID` carries the shell's process id; the engine watches it and leaves when it is gone, and writes it into `engine.lock` so the next start can tell a leftover engine from a live one (`backend/HASHOUT_LOG.md`).
- **A preferred port, so settings survive.** The interface keeps preferences, theme and language in the web view's `localStorage`, which belongs to the page's origin, and the origin carried a new port on every launch. Whether each web view keeps storage across ports was never established, so the question is removed: the shell sets `FORMMORPHEUS_PORT_PREFER=9496` and the engine binds it when it is free, a random port only when it is not. 9494 is the dev engine and 9495 is Pen Link, so 9496 is the next free one in the app's range. A second copy on another data folder gets a random port and its own storage, as before.
- **One data folder for a portable copy on Windows.** With the engine in `engine\`, "beside the engine" is no longer the install folder, so the engine's own portable rule would have put `FormmorpheusData` inside `engine\` while the web view's data stayed beside the app. The shell now names the folder itself (`data_given`: `--user-data-dir`, else on Windows `FormmorpheusData` beside the app when `--portable` or a `portable` or `portable.txt` file is there) and passes it as `FORMMORPHEUS_DATA_DIR`. The same value feeds the log path in the failure dialog.
- **tauri.windows.conf.json** is new: no `externalBin` on Windows and the `engine/` folder as a resource, the way `tauri.macos.conf.json` does it for macOS. `packaged::engine_folder` already looks in `engine\` beside the app. Linux keeps the one-file sidecar. formcompiler merges its own settings into this file and keeps what is there.
- **The splash, from FormDeck's fuller reveal.** On Linux the main window is now built unseen at opacity 0 (GTK) the way macOS builds it at alpha 0, in place of visible behind the splash. `app_ready` takes the page's background colour and gives it to the main window before it is shown, so a light theme does not open on a dark frame; without the argument nothing changes. The declared window is still the splash alone, the main window is built after the engine answers, and the splash stays at least 2.6 seconds.
- Not run on macOS or Windows from here. `cargo check --locked` passes for `x86_64-pc-windows-msvc`, `aarch64-apple-darwin` and `x86_64-apple-darwin`.

## v0.20.0 · the key, the capability, no inspector, macOS 13

- refers-to: src/main.rs :: setup (key_pattern, key_script), build_main, allow_page, origin_of, engine_failed; src/engine_start.rs :: Wait::Key; capabilities/default.json; Cargo.toml (tauri features); tauri.conf.json (csp, minimumSystemVersion); ../frontend/vite.config.ts
- kind: decision
- logged: v0.20.0 · 2026-11-22

- **The window key.** The shell sets `FORMMORPHEUS_WINDOW_KEY_STDOUT=1`, matches `formmorpheus-window-key: (...)` on the engine's standard output only, and passes the main window an initialization script that sets `window.__FORMMORPHEUS_WINDOW_KEY` when `location.origin` is exactly the engine's `http://127.0.0.1:<port>`, so a page the window might be sent to elsewhere never sees it. The start loop ends when it has both the address and the key; ten seconds after the address with no key is its own failure ("waited 10 seconds for its engine to hand over the key"). `Tail` drops any line containing `window-key`, so the key cannot reach the failure dialog. FormDeck's loop, with this app's names.
- **The capability covers one origin.** `default.json` granted the app commands, `shell:allow-open` and the dialogs to every page on `http://127.0.0.1:*`, which is every local web server on the computer. It now names no remote address at all. `allow_page` reads the permission list out of that same file (compiled in with `include_str!`) and grants it at run time, through `CapabilityBuilder`, to the single origin the main window is about to open: the engine's own address with its real port, or the dev server's. So the list of permissions still lives in one place, and no other local port holds them. The splash needs no permission and has none.
- **No inspector, no source maps.** The `devtools` feature is off the `tauri` crate, so a release build cannot open the web inspector (a debug build still can: Tauri turns it on for debug by itself). `vite.config.ts` builds without source maps; the frozen engine's `frontend_dist` has no `.map` file.
- **A CSP for the splash.** `tauri.conf.json` `csp` was null. That setting only governs pages Tauri itself serves, which here is the splash alone; it now allows the splash's own image, style and script and nothing else. The main page's policy is a header the engine sends (`backend/HASHOUT_LOG.md`), because Tauri's setting does not reach a page loaded from another address.
- **Minimum macOS 13.** `minimumSystemVersion` was 11.0, while the build's CSS target and the interface's own start check already said macOS 13 web views. The installer now refuses an older macOS in place of installing an app that opens on its "cannot start on this system" message. The registry entry in formcompiler needs the same value (the owner's list).
- **Percent signs in a Linux dialog.** GTK reads a message dialog's text as a format string, so the `%20` in a logged address came out as digits. On Linux the text is passed with `%` doubled.
- Run for real here, on Linux, as a debug build under a virtual display with a frozen engine: the splash (360 by 200, rounded, mark, bar), then the main window with the library loaded, which shows that the key reached the page, that `app_ready` came through the run-time capability (the window appeared at about 4.5 seconds, not at the 20 second fallback) and that both policies let the app run in WebKitGTK. With an engine frozen before the key existed: the ten-second key failure dialog with the engine's last lines and log path. Ending the engine under the open window: the "has to close" dialog, then no process left. Closing the window: no dialog, no process left, lock released. `cargo check --locked` passes for Linux, Windows and both Mac targets.

## v0.19.0 · the launchers and the Windows engine folder

- refers-to: ../formmorpheus; ../formmorpheus.bat; ../build_app; ../build_app.bat; ../setup/lib.sh :: fm_python, fm_native_path, fm_venv; ../setup/freeze_backend; ../setup/*.bat; ../setup/install_desktop; ../backend/oc_install.bat; ../.gitattributes
- kind: decision
- logged: v0.19.0 · 2026-11-22

- **The twins match.** `formmorpheus.bat` knew `install` and a boot. It now has every command of `./formmorpheus` (`ios` says it is macOS only and exits 2), each calling a `setup\*.bat` twin of the bash script of the same name, the way FormTools lays them out. `formmorpheus_oc_install.bat` used to change into `backend` and then look for `frontend\oc_install.bat` from there; it now calls `setup\install_all.bat`, which uses full paths.
- **One Python choice.** Windows: `setup\find_python.bat` sets `FM_PY` to `py -3.12`, else `py -3` when it is 3.12 or newer, else `python` when it is 3.12 or newer, else stops with "Python 3.12 or newer is required". `backend\oc_install.bat`, `build_app.bat`, `doctor.bat` and `lint` use it; before, they took plain `python` unchecked. Bash: `fm_python` in `lib.sh` walks python3.12, 3.13, 3.14, python3, the order `backend/oc_install` already had; `build_app` walked 3.13 first.
- **Contract mode.** `install-desktop` on both launchers installs `backend/requirements_desktop.txt` into the venv (running the normal install first when there is no venv). `build_app --config X` used to exit 2; it now passes each `--config` on to `tauri build` after the script's own signing one, and `build_app.bat` takes `--config`, `--bundles` and `--clean` too. cmd splits `msi,nsis` at the comma, so the batch file joins the pieces after `--bundles` back together. A `--config` file path is dependable on Windows; inline JSON through cmd is not. The registry stays in commands mode until the owner switches it.
- **The Windows engine is a folder with no console.** `setup\freeze_backend.bat` is the one Windows freeze: `--onedir --noconsole` into `src-tauri\engine`, self-checked by exit code (it prints nothing without a console). `FORMMORPHEUS_ENGINE_WINDOWED=0` keeps the console for someone debugging. `build_app.bat` calls it in place of its own one-file freeze, and the bash `freeze_backend` does the same under Git Bash. macOS stays a folder, Linux stays one file in `binaries/`. `FORMMORPHEUS_TARGET` no longer matters on Windows, since no file is named by triple there.
- **`setup/desktop_build` removed** (`git rm`). Nothing called it, and it built without the tool checks, the install step and the signing settings that `build_app` has. Its whole body was: build the frontend, freeze the backend, `tauri build`.
- **Line endings.** `.gitattributes` gives `*.bat` and `*.cmd` CRLF in a checkout. cmd can miss a `goto` or `call :label` target in a file with LF endings, and `formmorpheus.bat` and `build_app.bat` now depend on labels. The two batch files in `frontend/` were stored with CRLF and were renormalized; their text is unchanged.
- None of the batch files was run: there is no Windows here. Each was read line by line for labels, `call` and `errorlevel`. `TEST_PLAN.md` section 2.8 has the steps.

## v0.18.4 · the build scripts

- refers-to: ../build_app; ../build_app.bat; ../setup/freeze_backend; ../rust-toolchain.toml; ../.github/workflows/ci.yml :: tauri
- kind: decision
- logged: v0.18.4 · 2026-11-22

- **keyring.** Both freeze commands passed `--collect-submodules keyring`. The engine neither depends on nor imports keyring, so PyInstaller only printed a warning that the package was not found. The argument is gone from `freeze_backend` and from `build_app.bat`; both now collect the submodules of `app` and `uvicorn` only.
- **One Windows signing route.** formcompiler's release run puts `WINDOWS_CERT_THUMBPRINT` in the environment and also writes `tauri.windows.conf.json` with a `signCommand`, after dropping any `certificateThumbprint` from that file. `build_app.bat` then added `certificateThumbprint` back through `--config`, so one build carried both. Now, when `tauri.windows.conf.json` exists and names `signCommand`, the script passes no signing `--config` and says which route it took; the thumbprint is used only when there is no `signCommand`. A build by hand with only the thumbprint set signs as before, and one with neither is unsigned as before.
- **The Mac app in the log.** `build_app` looked for `formmorpheus.app`, but `productName` is `FormMorpheus`, so the last lines of a macOS build never named the app. It now lists whatever `.app` is in `bundle/macos`, so the line cannot go stale with the product name again.
- **Rust pinned.** `rust-toolchain.toml` at the repository root names 1.97.0 (minimal profile), and the CI job installs the same version in place of `stable`. rustup reads the file from any folder below it, so `cargo` in `src-tauri`, `build_app` and a release runner all compile with one compiler. 1.97.0 is the version `cargo check --locked` was run with for this change; `rust-version` in `Cargo.toml` (1.77.2, the oldest that may build it) is unchanged. To move it: change the file and the CI line together and run `cargo check --locked`.

## v0.18.3 · Windows engine data

- `../build_app.bat` froze the engine without `app/penlink_static`, which `../setup/freeze_backend` has carried since v0.15.0, so a Windows build had no Pen Link page. The `pyinstaller` line now carries `--add-data "%~dp0backend\app\penlink_static;app\penlink_static"` beside the `frontend_dist` entry (same destination as the script, spelled the way `build_app.bat` spells paths).
- Compared the two freeze commands: the only other differences are macOS-only in `freeze_backend` (one-folder mode, code signing with the entitlements file, `FORMMORPHEUS_PYI_ARCH`). Neither passes `--hidden-import`; both collect the submodules of `app`, `uvicorn` and `keyring`.

## v0.18.0 · app icon

- `icons/` regenerated with `frontend/node_modules/.bin/tauri icon ../assets/icon_src/formmorpheus-icon-1024.png -o ../src-tauri/icons` (run from `frontend/`): `icon.icns`, `icon.ico` (16 to 256), `icon.png` (512), `32x32.png`, `128x128.png`, `128x128@2x.png`. The CLI also writes `android/`, `ios/`, `Square*Logo.png`, `StoreLogo.png` and `64x64.png`; they were deleted because `tauri.conf.json` lists only the five files and the CLI's iOS set is not used (the iPad icon is made separately). macOS keeps the supplied margin and shadow (the macOS icon grid); Windows and Linux use the same art.
- `tauri.conf.json` `bundle.icon` is unchanged and every path resolves. `setup/desktop_build` still checks `icons/icon.icns`.
- iPad: `ios/App/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png` is the squircle scaled to fill 1024, opaque RGB, corners and rim filled with the squircle's own edge colour row by row (no seam under the system mask), plus a single-size universal `Contents.json` and `Assets.xcassets/Contents.json`.
- `splash.html` now draws `mark.png` (see `frontend/HASHOUT_LOG.md`); the radius and the formmorpheusSplashDone hook are unchanged.

## Org-navi-map

```
src-tauri/
├── Cargo.toml                  tauri 2 (macos-private-api), shell, dialog, single-instance; objc2 on macOS
├── Cargo.lock                  pinned crate versions
├── build.rs                    APP_COMMANDS: app_ready, set_window_title, text_edit, take_pending_opens
├── tauri.conf.json             splash window (360 x 200, transparent, hidden), bundle, .fmo association, externalBin engine
├── tauri.macos.conf.json       macOS overrides (engine folder as a resource)
├── capabilities/default.json   remote origins 127.0.0.1:* and localhost:5194, window and app command permissions
├── entitlements.plist          hardened runtime entitlements
├── icons/                      app icons (32, 128, 256, 512, icns, ico)
├── binaries/.gitkeep           frozen engine sidecar lands here (ignored)
└── src/
    ├── main.rs                 launch, engine spawn and port handshake, main window, open queue, single instance
    ├── reveal.rs               SPLASH_MIN 2600 ms, BAR_FINISH 220 ms, FALLBACK 20 s, round_splash, conceal, app_ready, show_main
    ├── traffic_lights.rs       lights centred in the 38 px title row, set_window_title
    ├── text_edit.rs            menu Edit actions sent to a focused text field (macOS)
    ├── packaged.rs             where the one-folder engine lives in the bundle
    ├── recent.rs               note_recent_document: the OS recent list
    └── window_state.rs         window size and place kept between launches
```

---

## Table of contents

- [src/main.rs](#main)
- [src/reveal.rs](#reveal)
- [src/recent.rs and distribution](#distribution)

---

## src/main.rs {#main}

### src/main.rs · dev_url
- refers-to: src/main.rs :: dev_url, build_main
- kind: explainer
- logged: v0.3.0 · 2026-10-30

Debug builds only: `FORMMORPHEUS_DEV_URL` (for example `http://localhost:5194`) skips the engine and loads the Vite dev server, so `./formmorpheus desktop dev` shows live edits. Release builds always start the engine and load what it serves.

### src/main.rs · dropped from formvis
- refers-to: src/main.rs :: whole file
- kind: removed-code
- logged: v0.3.0 · 2026-10-30

Not carried over from formvis 1.98.4 `src-tauri/src/main.rs`: the updater, system font commands, display and native wgpu renderer, the exit gate, run flags, recent documents (`note_recent_document`, which was registered but missing from build.rs and the capability), renderer crash recovery, interface zoom, display-server choice and the integration module. formmorpheus does not use them yet.

---

## src/reveal.rs {#reveal}

### src/reveal.rs · show_main
- refers-to: src/reveal.rs :: show_main
- kind: warning-context
- logged: v0.3.0 · 2026-10-30

The page must call `invoke('app_ready')` after its first paint (`revealApp` in `frontend/src/ui/dom.ts` does), or the window waits for the 20 s fallback. The finish hook name `formmorpheusSplashDone` must match `frontend/public/splash.html`. Keep the CSS radius in splash.html and the native 16 px mask equal.

### src/reveal.rs · BUILD_VISIBLE
- refers-to: src/reveal.rs :: BUILD_VISIBLE; tauri.conf.json :: app.windows[splash].alwaysOnTop
- kind: fix
- logged: v0.3.0 · 2026-10-30

Off macOS the main window is built visible (as in formvis), and the launch run on Linux showed it mapped over the splash at about 1.1 s, so the splash was seen for about 0.5 s instead of 2.6 s. Building it hidden was rejected: a hidden web view can stop its animation frames, and `revealApp` signals through them, which would leave the person on the splash until the 20 s fallback. Fix: the splash window is `alwaysOnTop`, so the empty main window waits behind it. Verified on Linux under Xvfb with openbox: the splash stays in front from 0.8 s until it closes over the finished Home screen. Windows is not run here.

---

## src/recent.rs and distribution {#distribution}

### src/recent.rs · note_recent_document
- refers-to: src/recent.rs :: note_recent_document; build.rs :: APP_COMMANDS; capabilities/default.json
- kind: explainer
- logged: v0.6.0 · 2026-10-30

Adds a saved or opened `.fmo` to the OS recent list: macOS NSDocumentController, Windows SHAddToRecentDocs, Linux gtk RecentManager (the gtk crate is now a direct dependency, already in the tree through Tauri). The frontend calls it after a save and after an open from a path, desktop only. The macOS and Windows branches come from formvis and are not compiled here.

### src/main.rs · pending opens consumed
- refers-to: src/main.rs :: take_pending_opens; frontend/src/app/app.ts :: openFromPath; backend/app/routers/files.py
- kind: fix
- logged: v0.6.0 · 2026-10-30

The single-instance queue existed since v0.3.0 but nothing read it. The frontend now drains it at start and on `formmorpheus://open-paths`, and reads each path through the engine's `GET /api/files/read` (absolute paths ending in `.fmo` only). On Linux the single-instance plugin needs a D-Bus session bus; without one a second window opens. Several paths at once open in turn and the last one stays.

### build_app · bundles and signing
- refers-to: ../build_app; ../build_app.bat; tauri.conf.json :: bundle
- kind: explainer
- logged: v0.6.0 · 2026-10-30

Tauri config cannot read env vars, so the conf keeps null signing placeholders and `build_app` passes `APPLE_SIGNING_IDENTITY` or `WINDOWS_CERT_THUMBPRINT` through `--config` only when set; unset gives an unsigned build (ad-hoc on macOS). `APPIMAGE_EXTRACT_AND_RUN=1` lets the AppImage build w/o FUSE. Verified: Linux deb and AppImage in 317 s, splash then Home, a second launch w/ a `.fmo` opened in the first window. `build_app.bat` and the macOS path are unrun; `setup/desktop_build` is no longer called.

### src/folder.rs · reveal_folder
- refers-to: src/folder.rs; src/main.rs; build.rs; capabilities/default.json
- kind: explainer
- logged: v0.12.0 · 2026-10-30

Show brush folder needs to open a folder. The shell plugin's default open scope accepts only mailto, tel and http(s) URLs, so a folder path was refused and the panel fell back to showing the path. `reveal_folder` opens a folder only when it lies inside the engine data folder, w/ xdg-open, open or explorer; its permission is generated by build.rs like the other app commands. Compiled (`cargo check`); not run in a desktop window here.

### Info.plist, entitlements.plist · microphone
- refers-to: Info.plist; entitlements.plist
- kind: explainer
- logged: v0.13.0 · 2026-10-31

Recording a voice-over needs the microphone: macOS asks w/ the `NSMicrophoneUsageDescription` text in `Info.plist`, and the hardened runtime needs `com.apple.security.device.audio-input` in the entitlements. Neither was built or run here (no macOS); the Linux and Windows webviews' microphone prompts are untested.

### Pen tablets · no shell change
- refers-to: src/main.rs :: build_main
- kind: explainer
- logged: v0.15.0 · 2026-10-31

Windows press-and-hold right click and pen flicks: no WebView2 browser argument is known to turn them off, and `WebviewWindowBuilder::additional_browser_args` replaces Tauri's default arguments, which could not be checked on Windows here. Left alone. The interface handles it in the page: `touch-action: none` and no text selection on the paint canvas, the same plus no touch callout on the Pen and Tablet test pad, and `contextmenu` is cancelled on both. If a held pen tap still opens a menu on a real Windows machine, try the browser argument then.

## v0.17.2 · platform

### src/main.rs · linux_graphics
- refers-to: src/main.rs :: linux_graphics, set_unless_set
- kind: explainer
- logged: v0.17.2

First thing in `main()`, Linux only. On NVIDIA (`/proc/driver/nvidia`) under Wayland it sets `__NV_DISABLE_EXPLICIT_SYNC=1`. `FORMMORPHEUS_SAFE_GRAPHICS=1` sets `WEBKIT_DISABLE_DMABUF_RENDERER=1`, `=2` also `WEBKIT_DISABLE_COMPOSITING_MODE=1`. A variable already set is never changed. Listed in README and CLAUDE.md.

### src/main.rs · allow_own_microphone
- refers-to: src/main.rs :: allow_own_microphone, origin_of; Cargo.toml :: webkit2gtk
- kind: explainer
- logged: v0.17.2

WebKitGTK has media stream off and denies unanswered permission requests, so Record sound failed. After the main window is built, `with_webview` turns on `enable-media-stream` and answers each permission request: allowed only when it is an audio-only user-media request and the page is on the origin the shell loaded (the engine address, or the dev URL); everything else is denied. `webkit2gtk = "2.0"` is a direct Linux dependency now, the version already in Cargo.lock through wry (one line added to the formmorpheus entry of the lock by hand; `cargo check --locked --offline` passes). Compiled only: not run against a real microphone here. macOS: `NSMicrophoneUsageDescription` (Info.plist) and `com.apple.security.device.audio-input` (entitlements.plist) are present.

### tauri.conf.json · Linux packages
- refers-to: tauri.conf.json :: bundle.linux
- kind: explainer
- logged: v0.17.2

Keys checked against `LinuxConfig`, `DebConfig`, `RpmConfig` and `AppImageConfig` in tauri-utils 2.10.2. deb depends `libwebkit2gtk-4.1-0 (>= 2.46)`, recommends the GStreamer good, bad and libav packages; rpm depends `webkit2gtk4.1 >= 2.46` and `gtk3` (Fedora names), recommends the matching GStreamer packages; the AppImage sets `bundleMediaFramework` true. `minimumSystemVersion` stays 11.0: the gate message, not the install check, covers an old engine. Recommendation: raise it to 13.0, since macOS 11 and 12 ship a WebKit without WebGL on offscreen surfaces and without audio encoding.

## v0.16.0 · Pen Link and .abr

### tauri.conf.json · WebView2 press-and-hold and flicks · researched again, no change
- refers-to: tauri.conf.json; src/main.rs :: build_main
- kind: explainer
- logged: v0.16.0 · 2026-10-31

Checked again, and `additionalBrowserArgs` stays unset. Facts found: the window option (`WindowConfig.additional_browser_args` in tauri-utils 2.8) hands wry the extra WebView2 arguments, and wry's own default is `--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection`; the docs say that using the option means those must be disabled again by hand, so a value would have to begin with that default to keep it. What was NOT found: any Chromium or WebView2 switch that turns off the pen's press-and-hold right click or the flick gestures. WebView2's own settings list (`CoreWebView2Settings`) and its environment option `AdditionalBrowserArguments` have no such entry, and the behaviour belongs to Windows (Pen and Windows Ink settings, "Press and hold for right-clicking", and the `WM_TABLET_QUERYSYSTEMGESTURESTATUS` reply of the window, which is native code, not a config string). With no verified flag, adding an argument could only risk a started-with-wrong-flags window, so the page-level guards from v0.15.0 stay the whole answer (`touch-action: none`, no callout, `contextmenu` cancelled on the canvas and test pad). If a Windows pen test still shows the menu, the next step is a native hook on the main window (answer `TABLET_DISABLE_PRESSANDHOLD | TABLET_DISABLE_FLICKS` to `WM_TABLET_QUERYSYSTEMGESTURESTATUS` through a window subclass), not a browser argument.
