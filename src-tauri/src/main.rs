#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::sync::Mutex;

use tauri::{Emitter, Manager, RunEvent, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_dialog::{DialogExt, MessageDialogKind};
use tauri_plugin_shell::process::{CommandChild, CommandEvent};
use tauri_plugin_shell::ShellExt;

mod close_guard;
#[cfg(target_os = "linux")]
mod desktop_entry;
mod engine_start;
mod packaged;
mod folder;
mod recent;
mod reveal;
#[cfg(target_os = "linux")]
mod system_wayland;
mod text_edit;
mod titlebar;
mod traffic_lights;
mod ui_scale;
#[cfg(windows)]
mod win_job;
mod window_state;
mod window_store;

const FALLBACK_SIZE: (f64, f64) = (1323.0, 860.0);
const MIN_SIZE: (f64, f64) = (980.0, 640.0);
const SCREEN_FRACTION: f64 = 0.9;
const TITLE: &str = "FormMorpheus";

#[cfg(target_os = "linux")]
const DESKTOP: desktop_entry::Spec = desktop_entry::Spec {
    id: "ai.nodemode.formmorpheus",
    name: "FormMorpheus",
    comment: "Animation: a Stage over a Timeline, drawn frame by frame, keyframed or performed live.",
    categories: "Graphics;2DGraphics;AudioVideo;Video;",
};

#[cfg(target_os = "linux")]
#[tauri::command]
fn desktop_entry_status(app: tauri::AppHandle, state: tauri::State<'_, desktop_entry::DesktopEntry>) -> desktop_entry::Status {
    desktop_entry::status(&app, &state, &DESKTOP)
}

#[cfg(target_os = "linux")]
#[tauri::command]
fn desktop_entry_set(app: tauri::AppHandle, on: bool) -> Result<desktop_entry::Outcome, String> {
    desktop_entry::set_enabled(&app, &DESKTOP, on)
}

#[cfg(not(target_os = "linux"))]
#[tauri::command]
fn desktop_entry_status() -> serde_json::Value {
    serde_json::json!({ "outcome": "none", "appimage": false, "enabled": false, "path": "" })
}

#[cfg(not(target_os = "linux"))]
#[tauri::command]
fn desktop_entry_set(on: bool) -> serde_json::Value {
    let _ = on;
    serde_json::json!({ "outcome": "none", "appimage": false, "enabled": false, "path": "" })
}

type EngineStep = Result<CommandEvent, Option<engine_start::Wait>>;

struct Backend(Mutex<Option<CommandChild>>);
struct DataGiven(Option<String>);

#[derive(Default)]
struct Opens {
    ready: bool,
    paths: Vec<String>,
}

struct OpenQueue(Mutex<Opens>);

fn kill_backend(handle: &tauri::AppHandle) {
    let state = handle.state::<Backend>();
    let child = state.0.lock().ok().and_then(|mut slot| slot.take());
    let Some(child) = child else { return };
    #[cfg(unix)]
    {
        let pid = child.pid().to_string();
        let signal = |sig: &str| {
            std::process::Command::new("kill")
                .args([sig, pid.as_str()])
                .stdout(std::process::Stdio::null())
                .stderr(std::process::Stdio::null())
                .status()
                .is_ok_and(|s| s.success())
        };
        if signal("-TERM") {
            for _ in 0..30 {
                std::thread::sleep(std::time::Duration::from_millis(50));
                if !signal("-0") {
                    return;
                }
            }
        }
    }
    #[cfg(windows)]
    win_job::end();
    let _ = child.kill();
}

fn start_limit(late: &tauri::async_runtime::Sender<EngineStep>, limit: std::time::Duration, wait: Option<engine_start::Wait>) {
    let late = late.clone();
    std::thread::spawn(move || {
        std::thread::sleep(limit);
        let _ = late.blocking_send(Err(wait));
    });
}

fn close_splash(handle: &tauri::AppHandle) {
    if let Some(splash) = handle.get_webview_window("splash") {
        let _ = splash.close();
    }
}

fn show_main_window(handle: &tauri::AppHandle) {
    if let Some(window) = handle.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn open_paths(handle: &tauri::AppHandle, paths: Vec<String>) {
    if paths.is_empty() {
        return;
    }
    let send = match handle.state::<OpenQueue>().0.lock() {
        Ok(opens) if opens.ready => Some(paths),
        Ok(mut opens) => {
            opens.paths.extend(paths);
            None
        }
        Err(_) => None,
    };
    if let Some(paths) = send {
        let _ = handle.emit("formmorpheus://open-paths", paths);
        show_main_window(handle);
    }
}

fn paths_from_args(args: &[String], cwd: Option<&str>) -> Vec<String> {
    args.iter()
        .skip(1)
        .filter(|arg| !arg.starts_with('-'))
        .filter_map(|arg| {
            let path = std::path::PathBuf::from(arg);
            let full = match cwd {
                Some(dir) if path.is_relative() => std::path::Path::new(dir).join(path),
                _ => path,
            };
            full.is_file().then(|| full.to_string_lossy().into_owned())
        })
        .collect()
}

#[tauri::command]
fn take_pending_opens(queue: tauri::State<OpenQueue>) -> Vec<String> {
    match queue.0.lock() {
        Ok(mut opens) => {
            opens.ready = true;
            std::mem::take(&mut opens.paths)
        }
        Err(_) => Vec::new(),
    }
}

fn user_data_dir_arg(args: &[String]) -> Option<String> {
    args.iter()
        .enumerate()
        .find_map(|(i, a)| {
            a.strip_prefix("--user-data-dir=")
                .map(str::to_string)
                .or_else(|| (a == "--user-data-dir").then(|| args.get(i + 1).cloned()).flatten())
        })
        .filter(|dir| !dir.is_empty())
}

#[cfg(windows)]
fn portable_web_view_data() {
    let Ok(exe) = std::env::current_exe() else { return };
    let Some(dir) = exe.parent() else { return };
    if dir.join("portable").is_file() || dir.join("portable.txt").is_file() {
        std::env::set_var("WEBVIEW2_USER_DATA_FOLDER", dir.join("FormmorpheusData").join("WebView2"));
    }
}

#[cfg(target_os = "linux")]
fn set_unless_set(name: &str, value: &str) {
    if std::env::var_os(name).is_none() {
        std::env::set_var(name, value);
    }
}

#[cfg(target_os = "linux")]
fn linux_graphics() {
    let wayland = std::env::var("XDG_SESSION_TYPE").is_ok_and(|v| v == "wayland");
    if wayland && std::path::Path::new("/proc/driver/nvidia").exists() {
        set_unless_set("__NV_DISABLE_EXPLICIT_SYNC", "1");
    }
    match std::env::var("FORMMORPHEUS_SAFE_GRAPHICS").as_deref() {
        Ok("1") => set_unless_set("WEBKIT_DISABLE_DMABUF_RENDERER", "1"),
        Ok("2") => {
            set_unless_set("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
            set_unless_set("WEBKIT_DISABLE_COMPOSITING_MODE", "1");
        }
        _ => {}
    }
}

fn origin_of(url: &str) -> String {
    let after = url.find("://").map_or(0, |i| i + 3);
    let end = url[after..].find('/').map_or(url.len(), |i| after + i);
    url[..end].to_string()
}

fn allow_page(handle: &tauri::AppHandle, origin: &str) -> bool {
    let listed: serde_json::Value = serde_json::from_str(include_str!("../capabilities/default.json")).unwrap_or_default();
    let mut capability = tauri::ipc::CapabilityBuilder::new("engine-page").local(false).remote(origin.to_string()).window("main");
    for permission in listed["permissions"].as_array().into_iter().flatten().filter_map(|entry| entry.as_str()) {
        capability = capability.permission(permission);
    }
    handle.add_capability(capability).is_ok()
}

#[cfg(target_os = "linux")]
fn allow_own_microphone(window: &tauri::WebviewWindow, origin: String) {
    use webkit2gtk::glib::Cast;
    use webkit2gtk::{PermissionRequestExt, SettingsExt, UserMediaPermissionRequest, UserMediaPermissionRequestExt, WebViewExt};
    let _ = window.with_webview(move |platform| {
        let view = platform.inner();
        if let Some(settings) = WebViewExt::settings(&view) {
            settings.set_enable_media_stream(true);
        }
        view.connect_permission_request(move |view, request| {
            let own_page = WebViewExt::uri(view)
                .is_some_and(|page| page == origin.as_str() || page.starts_with(&format!("{origin}/")));
            let audio_only = request
                .downcast_ref::<UserMediaPermissionRequest>()
                .is_some_and(|media| media.is_for_audio_device() && !media.is_for_video_device());
            if own_page && audio_only {
                request.allow();
            } else {
                request.deny();
            }
            true
        });
    });
}

fn dev_url() -> Option<String> {
    if cfg!(debug_assertions) {
        std::env::var("FORMMORPHEUS_DEV_URL").ok().filter(|url| !url.is_empty())
    } else {
        None
    }
}

fn build_main(handle: &tauri::AppHandle, url: &str, key_script: &str) -> bool {
    let Ok(parsed) = url.parse() else {
        return false;
    };
    if !allow_page(handle, &origin_of(url)) {
        return false;
    }
    let place = window_state::load(handle);
    let (width, height) = if place.width > 0.0 {
        (place.width, place.height)
    } else {
        handle
            .primary_monitor()
            .ok()
            .flatten()
            .map(|monitor| {
                let logical = monitor.size().to_logical::<f64>(monitor.scale_factor());
                (logical.width * SCREEN_FRACTION, logical.height * SCREEN_FRACTION)
            })
            .unwrap_or(FALLBACK_SIZE)
    };
    let builder = WebviewWindowBuilder::new(handle, "main", WebviewUrl::External(parsed))
        .title(TITLE)
        .initialization_script(window_store::script(handle, &origin_of(url)))
        .initialization_script(key_script)
        .initialization_script(titlebar::script(handle))
        .decorations(titlebar::decorated(handle))
        .visible(reveal::BUILD_VISIBLE)
        .background_color(reveal::BACKGROUND)
        .inner_size(width, height)
        .min_inner_size(MIN_SIZE.0, MIN_SIZE.1)
        .disable_drag_drop_handler();
    let builder = if place.width > 0.0 { builder.position(place.x, place.y) } else { builder.center() };
    #[cfg(target_os = "macos")]
    let builder = builder.title_bar_style(tauri::TitleBarStyle::Overlay).hidden_title(true);
    let builder = builder.on_page_load(|window, payload| {
        if matches!(payload.event(), tauri::webview::PageLoadEvent::Finished) {
            traffic_lights::place(&window.as_ref().window());
        }
    });
    match builder.build() {
        Ok(window) => {
            reveal::conceal(&window);
            traffic_lights::place(&window.as_ref().window());
            window_state::restore(&window, &place);
            #[cfg(target_os = "linux")]
            allow_own_microphone(&window, origin_of(url));
            true
        }
        Err(_) => false,
    }
}

fn engine_failed(handle: &tauri::AppHandle, failure: engine_start::Failure, tail: &engine_start::Tail) {
    let given = handle.try_state::<DataGiven>().and_then(|given| given.0.clone());
    let text = engine_start::message(&failure, &tail.lines(), engine_start::engine_log(given.as_deref()).as_deref());
    eprintln!("formmorpheus: {text}");
    if let Some(splash) = handle.get_webview_window("splash") {
        let _ = splash.hide();
    }
    #[cfg(target_os = "linux")]
    let text = text.replace('%', "%%");
    handle.dialog().message(text).title(engine_start::APP).kind(MessageDialogKind::Error).blocking_show();
    close_splash(handle);
    kill_backend(handle);
    std::process::exit(1);
}

fn engine_lost(handle: &tauri::AppHandle, code: Option<i32>, tail: &engine_start::Tail) {
    let ours = handle.state::<Backend>().0.lock().map(|slot| slot.is_some()).unwrap_or(false);
    if ours {
        window_state::flush(handle);
        engine_failed(handle, engine_start::Failure::Lost(code), tail);
    }
}

fn data_given(args: &[String]) -> Option<String> {
    if let Some(dir) = user_data_dir_arg(args) {
        return Some(dir);
    }
    #[cfg(windows)]
    {
        let dir = std::env::current_exe().ok().and_then(|exe| exe.parent().map(std::path::Path::to_path_buf))?;
        if args.iter().any(|a| a == "--portable") || dir.join("portable").is_file() || dir.join("portable.txt").is_file() {
            return Some(dir.join("FormmorpheusData").to_string_lossy().into_owned());
        }
    }
    None
}

fn main() {
    #[cfg(target_os = "linux")]
    system_wayland::use_system_wayland();
    #[cfg(target_os = "linux")]
    linux_graphics();
    reveal::mark_launch();
    #[cfg(windows)]
    portable_web_view_data();
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
            open_paths(app, paths_from_args(&args, Some(&cwd)));
            show_main_window(app);
        }))
        .manage(OpenQueue(Mutex::new(Opens::default())))
        .manage(window_state::Memory::default())
        .manage(close_guard::CloseGuard::default())
        .manage(Backend(Mutex::new(None)));
    #[cfg(target_os = "linux")]
    let app = app.manage(desktop_entry::DesktopEntry::default());
    let app = app
        .on_window_event(|window, event| {
            window_state::track(window, event);
            close_guard::on_event(window, event);
            if window.label() == "main"
                && matches!(
                    event,
                    tauri::WindowEvent::Resized(_)
                        | tauri::WindowEvent::Focused(_)
                        | tauri::WindowEvent::ThemeChanged(_)
                        | tauri::WindowEvent::ScaleFactorChanged { .. }
                )
            {
                traffic_lights::place(window);
            }
        })
        .invoke_handler(tauri::generate_handler![
            take_pending_opens,
            recent::note_recent_document,
            traffic_lights::set_window_title,
            reveal::app_ready,
            text_edit::text_edit,
            folder::reveal_folder,
            desktop_entry_status,
            desktop_entry_set,
            ui_scale::ui_scale_get,
            ui_scale::ui_scale_set,
            titlebar::titlebar_get,
            titlebar::titlebar_set,
            window_store::window_store_set,
            close_guard::close_guard
        ])
        .on_page_load(|webview, _payload| {
            if webview.label() != "splash" {
                ui_scale::apply(webview);
            }
        })
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let handle = app.handle().clone();
            #[cfg(target_os = "linux")]
            desktop_entry::sync(&handle, &DESKTOP);
            reveal::round_splash(&handle);
            let launch_args: Vec<String> = std::env::args().collect();
            open_paths(&handle, paths_from_args(&launch_args, None));
            if let Some(url) = dev_url() {
                if !build_main(&handle, &url, "") {
                    std::thread::spawn(move || engine_failed(&handle, engine_start::Failure::Window, &engine_start::Tail::default()));
                }
                return Ok(());
            }
            let given = data_given(&launch_args);
            app.manage(DataGiven(given.clone()));
            let portable = launch_args.iter().any(|a| a == "--portable");
            let command = match packaged::engine_folder() {
                Some(program) => Ok(app.shell().command(program)),
                None => app.shell().sidecar("formmorpheus-engine").map_err(|_| engine_start::Failure::Missing),
            };
            let started = command.and_then(|engine| {
                let mut engine = engine
                    .env("FORMMORPHEUS_PORT", "0")
                    .env("FORMMORPHEUS_PORT_PREFER", engine_start::PORT_PREFER)
                    .env("FORMMORPHEUS_WINDOW_KEY_STDOUT", "1")
                    .env(engine_start::SHELL_ENV, std::process::id().to_string());
                if let Some(dir) = &given {
                    engine = engine.env(engine_start::DATA_ENV, dir);
                }
                if portable {
                    engine = engine.env("FORMMORPHEUS_PORTABLE", "1");
                }
                engine.spawn().map_err(|err| engine_start::Failure::NotStarted(err.to_string()))
            });
            let (mut rx, child) = match started {
                Ok(pair) => pair,
                Err(failure) => {
                    std::thread::spawn(move || engine_failed(&handle, failure, &engine_start::Tail::default()));
                    return Ok(());
                }
            };
            #[cfg(windows)]
            win_job::hold_pid(child.pid());
            *app.state::<Backend>().0.lock().unwrap() = Some(child);

            tauri::async_runtime::spawn(async move {
                let pattern = regex::Regex::new(r"http://127\.0\.0\.1:(\d+)").unwrap();
                let (tx, mut events) = tauri::async_runtime::channel::<EngineStep>(64);
                let late = tx.clone();
                tauri::async_runtime::spawn(async move {
                    while let Some(event) = rx.recv().await {
                        if tx.send(Ok(event)).await.is_err() {
                            break;
                        }
                    }
                    let _ = tx.send(Err(None)).await;
                });
                start_limit(&late, engine_start::Wait::Address.limit(), Some(engine_start::Wait::Address));
                let key_pattern = regex::Regex::new(r"formmorpheus-window-key: ([A-Za-z0-9_-]{32,})").unwrap();
                let mut port: Option<u16> = None;
                let mut key: Option<String> = None;
                let mut waiting = false;
                let mut stopped = false;
                let mut tail = engine_start::Tail::default();
                let mut failure = engine_start::Failure::Stopped(None);
                while let Some(step) = events.recv().await {
                    let text = match step {
                        Ok(CommandEvent::Stdout(bytes)) => {
                            let text = String::from_utf8_lossy(&bytes).into_owned();
                            if key.is_none() {
                                key = key_pattern.captures(&text).map(|found| found[1].to_string());
                            }
                            text
                        }
                        Ok(CommandEvent::Stderr(bytes)) => String::from_utf8_lossy(&bytes).into_owned(),
                        Ok(CommandEvent::Terminated(ended)) => {
                            failure = engine_start::Failure::Stopped(ended.code);
                            stopped = true;
                            start_limit(&late, engine_start::EXIT_WAIT, None);
                            continue;
                        }
                        Ok(_) => continue,
                        Err(None) => break,
                        Err(Some(_)) if stopped => break,
                        Err(Some(engine_start::Wait::Address)) if port.is_some() => continue,
                        Err(Some(wait)) => {
                            failure = engine_start::Failure::TimedOut(wait);
                            break;
                        }
                    };
                    for line in text.lines() {
                        tail.push(line);
                    }
                    if port.is_none() {
                        port = pattern.captures(&text).and_then(|found| found[1].parse::<u16>().ok());
                    }
                    if port.is_some() && key.is_some() {
                        break;
                    }
                    if port.is_some() && !waiting {
                        waiting = true;
                        start_limit(&late, engine_start::Wait::Key.limit(), Some(engine_start::Wait::Key));
                    }
                }
                let (Some(found), Some(key)) = (port.filter(|_| !stopped), key) else {
                    engine_failed(&handle, failure, &tail);
                    return;
                };
                let origin = format!("http://127.0.0.1:{found}");
                let key_script = format!("if (window.location.origin === {origin:?}) {{ window.__FORMMORPHEUS_WINDOW_KEY = {key:?}; }}");
                if !build_main(&handle, &origin, &key_script) {
                    engine_failed(&handle, engine_start::Failure::Window, &engine_start::Tail::default());
                    return;
                }
                while let Some(step) = events.recv().await {
                    match step {
                        Ok(CommandEvent::Stdout(bytes)) | Ok(CommandEvent::Stderr(bytes)) => {
                            for line in String::from_utf8_lossy(&bytes).lines() {
                                tail.push(line);
                            }
                        }
                        Ok(CommandEvent::Terminated(ended)) => {
                            engine_lost(&handle, ended.code, &tail);
                            return;
                        }
                        Err(None) => {
                            engine_lost(&handle, None, &tail);
                            return;
                        }
                        _ => {}
                    }
                }
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building the formmorpheus app");

    app.run(|handle, event| match event {
        RunEvent::Exit => {
            window_state::flush(handle);
            kill_backend(handle);
        }
        RunEvent::MenuEvent(event) if event.id() == close_guard::QUIT => close_guard::quit(handle),
        #[cfg(target_os = "macos")]
        RunEvent::Opened { urls } => {
            let paths = urls.iter().filter_map(|url| url.to_file_path().ok()).map(|path| path.to_string_lossy().into_owned()).collect();
            open_paths(handle, paths);
            show_main_window(handle);
        }
        _ => {}
    });
}
