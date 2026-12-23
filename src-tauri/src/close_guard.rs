use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter, Manager, Window, WindowEvent};

pub const QUIT: &str = "app-quit";
const ASK_LIMIT: Duration = Duration::from_secs(8);

#[derive(Default)]
pub struct CloseGuard {
    armed: Mutex<bool>,
    allowed: Mutex<bool>,
    asked: Mutex<Option<Instant>>,
}

#[tauri::command]
pub fn close_guard(window: tauri::WebviewWindow, action: String) -> Result<(), String> {
    let guard = window.state::<CloseGuard>();
    match action.as_str() {
        "ready" => *guard.armed.lock().unwrap() = true,
        "off" => *guard.armed.lock().unwrap() = false,
        "ask" => {
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
        "close" => {
            *guard.allowed.lock().unwrap() = true;
            *guard.asked.lock().unwrap() = None;
            window.close().map_err(|e| e.to_string())?;
        }
        "stay" => *guard.asked.lock().unwrap() = None,
        _ => return Err(format!("close_guard: no action {action}")),
    }
    Ok(())
}

pub fn on_event(window: &Window, event: &WindowEvent) {
    let WindowEvent::CloseRequested { api, .. } = event else { return };
    if window.label() != "main" {
        return;
    }
    let guard = window.state::<CloseGuard>();
    if *guard.allowed.lock().unwrap() || !*guard.armed.lock().unwrap() {
        return;
    }
    let mut asked = guard.asked.lock().unwrap();
    if asked.is_some_and(|at| at.elapsed() > ASK_LIMIT) {
        return;
    }
    api.prevent_close();
    if asked.is_none() {
        *asked = Some(Instant::now());
        let _ = window.emit_to("main", "formmorpheus://close-requested", ());
    }
}

pub fn quit(handle: &AppHandle) {
    let armed = *handle.state::<CloseGuard>().armed.lock().unwrap();
    match handle.get_webview_window("main").filter(|_| armed) {
        Some(window) => {
            let _ = window.close();
        }
        None => handle.exit(0),
    }
}
