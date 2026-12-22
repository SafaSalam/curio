//! Curio desktop shell: tray icon, background ticker, single lesson popup.
//!
//! Scheduling decisions live in the web layer (`@curio/scheduling`), shared
//! with web and mobile. This file gives it what a browser can't: a process
//! that survives the window closing, a wake-from-sleep signal, a tray menu,
//! launch at login, and one always-on-top reading window.

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant, SystemTime};

use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, RunEvent, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, WindowEvent,
};

const MAIN: &str = "main";
const POPUP: &str = "popup";
const HIDDEN_FLAG: &str = "--hidden";
const TICK: Duration = Duration::from_secs(20);

/// True when the OS launched us at login; we then start in the tray.
static LAUNCHED_HIDDEN: AtomicBool = AtomicBool::new(false);

/// A delivery key is `YYYY-MM-DD:morning` or `YYYY-MM-DD:evening`.
pub fn is_valid_delivery_key(key: &str) -> bool {
    let Some((date, slot)) = key.split_once(':') else {
        return false;
    };
    let b = date.as_bytes();
    let date_ok = b.len() == 10
        && b[4] == b'-'
        && b[7] == b'-'
        && b.iter()
            .enumerate()
            .all(|(i, c)| i == 4 || i == 7 || c.is_ascii_digit());
    date_ok && (slot == "morning" || slot == "evening")
}

/// Routes the main window may be asked to show (hash routes only).
pub fn is_valid_route(route: &str) -> bool {
    route.starts_with("#/")
        && route.len() < 200
        && route[2..]
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '/' | '-' | '_' | '?' | '=' | '&'))
}

/// After sleep the wall clock jumps ahead of the monotonic clock (which,
/// on most platforms, does not advance while suspended). Clock changes
/// backwards are reported too so the scheduler re-evaluates.
pub fn detect_wake(wall_elapsed: Option<Duration>, mono_elapsed: Duration, tick: Duration) -> bool {
    match wall_elapsed {
        None => true,
        Some(w) => w > mono_elapsed + Duration::from_secs(30) || w > tick * 4,
    }
}

fn show_main_window(app: &AppHandle) {
    if let Some(w) = app.get_webview_window(MAIN) {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

#[tauri::command]
fn show_main(app: AppHandle, route: Option<String>) -> Result<(), String> {
    show_main_window(&app);
    if let Some(route) = route {
        if !is_valid_route(&route) {
            return Err("invalid route".into());
        }
        app.emit_to(MAIN, "navigate", route)
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Opens the lesson popup, or reuses it if it is already open, so a second
/// delivery (or a double trigger) never stacks windows.
///
/// Must stay `async`: a synchronous command runs on the main thread, and
/// creating a webview window from there deadlocks on Windows (wry#583).
#[tauri::command]
async fn open_popup(app: AppHandle, key: String) -> Result<bool, String> {
    if !is_valid_delivery_key(&key) {
        return Err("invalid delivery key".into());
    }
    if let Some(w) = app.get_webview_window(POPUP) {
        app.emit_to(POPUP, "popup-show", &key)
            .map_err(|e| e.to_string())?;
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        return Ok(false);
    }
    let key_json = serde_json::to_string(&key).map_err(|e| e.to_string())?;
    let window = WebviewWindowBuilder::new(&app, POPUP, WebviewUrl::App("index.html".into()))
        .title("Curio · Today's lesson")
        .inner_size(420.0, 560.0)
        .min_inner_size(340.0, 420.0)
        .always_on_top(true)
        .visible(false)
        .initialization_script(format!("window.__CURIO_POPUP_KEY__ = {key_json};"))
        .build()
        .map_err(|e| e.to_string())?;
    place_bottom_right(&window);
    window.show().map_err(|e| e.to_string())?;
    // Correct the estimate now that the window manager has added the frame.
    place_bottom_right(&window);
    let _ = window.set_focus();
    Ok(true)
}

/// Top-left position that puts a window of `size` in the bottom-right corner
/// of a work area, `margin` pixels in, without ever leaving the area.
pub fn bottom_right(
    area_pos: (i32, i32),
    area_size: (u32, u32),
    size: (u32, u32),
    margin: i32,
) -> (i32, i32) {
    let right = area_pos.0 + area_size.0 as i32;
    let bottom = area_pos.1 + area_size.1 as i32;
    let x = (right - size.0 as i32 - margin).max(area_pos.0);
    let y = (bottom - size.1 as i32 - margin).max(area_pos.1);
    (x, y)
}

/// Puts the popup in the bottom-right corner of the screen's work area
/// (the screen minus the taskbar or dock). Before the window is first shown
/// some platforms report its outer size as 0x0, so the inner size plus room
/// for a title bar is used until the real frame size is known.
fn place_bottom_right(window: &WebviewWindow) {
    let monitor = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten());
    let Some(monitor) = monitor else {
        return;
    };
    let scale = monitor.scale_factor();
    let size = match window.outer_size() {
        Ok(s) if s.width > 0 && s.height > 0 => (s.width, s.height),
        _ => match window.inner_size() {
            Ok(s) => (s.width, s.height + (40.0 * scale) as u32),
            Err(_) => return,
        },
    };
    let area = monitor.work_area();
    let (x, y) = bottom_right(
        (area.position.x, area.position.y),
        (area.size.width, area.size.height),
        size,
        (24.0 * scale) as i32,
    );
    let _ = window.set_position(PhysicalPosition::new(x, y));
}

#[tauri::command]
fn launched_hidden() -> bool {
    LAUNCHED_HIDDEN.load(Ordering::Relaxed)
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

/// Wakes the scheduler in the main webview every few seconds and right
/// after the machine resumes from sleep. Runs even while the window is hidden.
fn spawn_ticker(app: AppHandle) {
    std::thread::spawn(move || {
        let mut last_wall = SystemTime::now();
        let mut last_mono = Instant::now();
        loop {
            std::thread::sleep(TICK);
            let (wall, mono) = (SystemTime::now(), Instant::now());
            let woke = detect_wake(
                wall.duration_since(last_wall).ok(),
                mono.duration_since(last_mono),
                TICK,
            );
            let _ = app.emit_to(MAIN, "scheduler-tick", woke);
            last_wall = wall;
            last_mono = mono;
        }
    });
}

fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Open Curio", true, None::<&str>)?;
    let today = MenuItem::with_id(app, "today", "Today's lessons", true, None::<&str>)?;
    let library = MenuItem::with_id(app, "library", "Library", true, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", "Settings…", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit Curio", true, None::<&str>)?;
    let menu = Menu::with_items(
        app,
        &[
            &open,
            &PredefinedMenuItem::separator(app)?,
            &today,
            &library,
            &settings,
            &PredefinedMenuItem::separator(app)?,
            &quit,
        ],
    )?;
    let mut tray = TrayIconBuilder::with_id("curio")
        .tooltip("Curio — two lessons a day")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| {
            let route = match event.id.as_ref() {
                "open" => None,
                "today" => Some("#/"),
                "library" => Some("#/library"),
                "settings" => Some("#/settings"),
                "quit" => {
                    app.exit(0);
                    return;
                }
                _ => return,
            };
            show_main_window(app);
            if let Some(r) = route {
                let _ = app.emit_to(MAIN, "navigate", r);
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let hidden = std::env::args().any(|a| a == HIDDEN_FLAG);
    LAUNCHED_HIDDEN.store(hidden, Ordering::Relaxed);

    let app = tauri::Builder::default()
        // Must be first: a second launch focuses the running instance instead.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main_window(app)
        }))
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec![HIDDEN_FLAG]),
        ))
        .plugin(tauri_plugin_sql::Builder::default().build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            show_main,
            open_popup,
            launched_hidden,
            quit_app
        ])
        .setup(move |app| {
            build_tray(app.handle())?;
            spawn_ticker(app.handle().clone());
            if !hidden {
                show_main_window(app.handle());
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing the main window hides it; Curio keeps running in the tray.
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == MAIN {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building Curio");

    app.run(|_app, event| {
        // Only an explicit Quit (exit code set) ends the process.
        if let RunEvent::ExitRequested { api, code, .. } = event {
            if code.is_none() {
                api.prevent_exit();
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn popup_sits_inside_the_bottom_right_of_the_work_area() {
        // 1440x900 screen, 420x600 window (560 content + title bar), 24px margin.
        assert_eq!(
            bottom_right((0, 0), (1440, 900), (420, 600), 24),
            (996, 276)
        );
        // A Windows-style taskbar shrinks the work area: stay above it.
        let (x, y) = bottom_right((0, 0), (1920, 1040), (420, 600), 24);
        assert_eq!((x, y), (1476, 416));
        assert!(y + 600 <= 1040);
        // Second monitor to the right, at a non-zero origin.
        assert_eq!(
            bottom_right((1920, 0), (1280, 1024), (420, 600), 24),
            (2756, 400)
        );
    }

    #[test]
    fn popup_never_leaves_a_small_work_area() {
        assert_eq!(bottom_right((0, 0), (400, 500), (420, 600), 24), (0, 0));
        assert_eq!(
            bottom_right((100, 50), (300, 300), (420, 600), 24),
            (100, 50)
        );
    }

    #[test]
    fn delivery_keys() {
        assert!(is_valid_delivery_key("2026-03-10:morning"));
        assert!(is_valid_delivery_key("2026-12-31:evening"));
        assert!(!is_valid_delivery_key("2026-03-10:noon"));
        assert!(!is_valid_delivery_key("2026-3-10:morning"));
        assert!(!is_valid_delivery_key("2026-03-10"));
        assert!(!is_valid_delivery_key("abcd-ef-gh:morning"));
        assert!(!is_valid_delivery_key("2026-03-10:morning\";alert(1)//"));
    }

    #[test]
    fn routes() {
        assert!(is_valid_route("#/"));
        assert!(is_valid_route("#/read/the-veil-of-ignorance"));
        assert!(is_valid_route("#/library?tab=history"));
        assert!(!is_valid_route("https://example.com"));
        assert!(!is_valid_route("#/read/<script>"));
        assert!(!is_valid_route("javascript:alert(1)"));
    }

    #[test]
    fn wake_detection() {
        let tick = Duration::from_secs(20);
        assert!(!detect_wake(
            Some(Duration::from_secs(20)),
            Duration::from_secs(20),
            tick
        ));
        // Slept for an hour: wall clock moved, monotonic clock did not.
        assert!(detect_wake(
            Some(Duration::from_secs(3620)),
            Duration::from_secs(20),
            tick
        ));
        // Clock set backwards.
        assert!(detect_wake(None, Duration::from_secs(20), tick));
    }
}
