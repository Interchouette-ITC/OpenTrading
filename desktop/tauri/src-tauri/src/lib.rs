// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! OpenTrading Tauri shell (Phase 2: menus, bridge, AI chat window).

mod ai_chat;
mod env_config;
mod menu;
mod postgres_sidecar;
mod sidecars;
mod updater;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};

use sidecars::{
    assert_angular_electron_build, start_all_sidecars, wait_for_sidecars, SidecarManager,
    SidecarPaths,
};
use tauri::webview::PageLoadEvent;
use tauri::window::Color;
use tauri::{
    AppHandle, Manager, Monitor, PhysicalPosition, Position, State, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder,
};

const SPLASH_MIN_DISPLAY_MS: u64 = 1_500;
const APP_READY_TIMEOUT_MS: u64 = 15_000;
const SPLASH_LABEL: &str = "splash";
const MAIN_LABEL: &str = "main";
/// Matches splash.html body background (#0f172a).
const SPLASH_BG: Color = Color(0x0f, 0x17, 0x2a, 0xff);

struct AppState {
    sidecars: Mutex<Option<SidecarManager>>,
    ready_tx: Mutex<Option<std::sync::mpsc::Sender<()>>>,
    /// Set if the renderer notifies before the startup waiter is armed.
    ready_early: AtomicBool,
    /// True after the startup thread finished waiting for app-ready.
    ready_wait_done: AtomicBool,
    /// Splash HTML finished loading (safe to eval status into the DOM).
    splash_dom_ready: AtomicBool,
    /// Splash has been shown once (page-load or fallback).
    splash_revealed: AtomicBool,
    /// Status set before the splash DOM was ready.
    splash_pending_status: Mutex<Option<String>>,
}

/// Renderer signals that the Angular shell has painted.
#[tauri::command]
fn notify_app_ready(state: State<'_, AppState>) {
    if let Some(tx) = state.ready_tx.lock().ok().and_then(|mut g| g.take()) {
        let _ = tx.send(());
        println!("[startup] app ready");
        return;
    }
    if state.ready_wait_done.load(Ordering::SeqCst) {
        println!("[startup] app ready (after timeout)");
        return;
    }
    state.ready_early.store(true, Ordering::SeqCst);
    println!("[startup] app ready (early)");
}

fn splash_html_url(paths: &SidecarPaths) -> Result<url::Url, String> {
    let path = if paths.packaged {
        paths.resources_dir.join("splash.html")
    } else {
        paths.repo_root.join("desktop/tauri/src-tauri/splash.html")
    };
    url::Url::from_file_path(&path).map_err(|()| format!("invalid splash path: {}", path.display()))
}

fn eval_splash_status(splash: &WebviewWindow, message: &str) {
    let script = format!(
        r#"(function(){{var el=document.getElementById("splash-status");if(el)el.textContent={};}})();"#,
        serde_json::to_string(message).unwrap_or_else(|_| "\"\"".into())
    );
    if let Err(err) = splash.eval(&script) {
        eprintln!("[splash] status eval failed: {err}");
    }
}

fn apply_splash_status(app: &AppHandle, message: &str) {
    println!("[splash] {message}");
    let state = app.state::<AppState>();
    if !state.splash_dom_ready.load(Ordering::SeqCst) {
        if let Ok(mut pending) = state.splash_pending_status.lock() {
            *pending = Some(message.to_string());
        }
        return;
    }
    let Some(splash) = app.get_webview_window(SPLASH_LABEL) else {
        return;
    };
    eval_splash_status(&splash, message);
}

fn set_splash_status(app: &AppHandle, message: &str) {
    let app = app.clone();
    let message = message.to_string();
    let _ = app.clone().run_on_main_thread(move || {
        apply_splash_status(&app, &message);
    });
}

fn place_on_monitor(window: &WebviewWindow, monitor: &Monitor) {
    let mpos = monitor.position();
    let _ = window.set_position(Position::Physical(PhysicalPosition {
        x: mpos.x + 48,
        y: mpos.y + 48,
    }));
}

/// tao installs a Wayland HeaderBar (OS menu button) on every window. Clear it
/// before the first show so the user never sees it.
#[cfg(any(
    target_os = "linux",
    target_os = "dragonfly",
    target_os = "freebsd",
    target_os = "netbsd",
    target_os = "openbsd"
))]
fn prepare_splash_chrome(window: &WebviewWindow) {
    use gtk::prelude::GtkWindowExt;
    if let Ok(gtk_window) = window.gtk_window() {
        gtk_window.set_titlebar(None::<&gtk::Widget>);
        gtk_window.set_decorated(false);
    }
}

#[cfg(not(any(
    target_os = "linux",
    target_os = "dragonfly",
    target_os = "freebsd",
    target_os = "netbsd",
    target_os = "openbsd"
)))]
fn prepare_splash_chrome(_window: &WebviewWindow) {}

fn reveal_splash(app: &AppHandle, window: &WebviewWindow) {
    let state = app.state::<AppState>();
    if state.splash_revealed.swap(true, Ordering::SeqCst) {
        return;
    }
    prepare_splash_chrome(window);
    state.splash_dom_ready.store(true, Ordering::SeqCst);
    if let Ok(mut pending) = state.splash_pending_status.lock() {
        if let Some(message) = pending.take() {
            eval_splash_status(window, &message);
        }
    }
    let _ = window.show();
    let _ = window.set_focus();
}

/// Build splash hidden (Electron: show:false → ready-to-show). Never visible until
/// HTML is loaded and Wayland header chrome is cleared.
fn create_splash(app: &AppHandle, paths: &SidecarPaths) -> Result<WebviewWindow, String> {
    let url = splash_html_url(paths)?;
    let app_for_load = app.clone();
    let splash = WebviewWindowBuilder::new(app, SPLASH_LABEL, WebviewUrl::External(url))
        .title("OpenTrading")
        .inner_size(420.0, 160.0)
        .decorations(false)
        .resizable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .center()
        .visible(false)
        .background_color(SPLASH_BG)
        .on_page_load(move |window, payload| {
            if payload.event() == PageLoadEvent::Finished {
                reveal_splash(&app_for_load, &window);
            }
        })
        .build()
        .map_err(|e| e.to_string())?;
    // While still hidden: strip Wayland header before any possible show.
    prepare_splash_chrome(&splash);

    // Fallback if page-load never fires (still never show an unfinished frame).
    let app_fallback = app.clone();
    thread::spawn(move || {
        thread::sleep(Duration::from_secs(2));
        let _ = app_fallback.clone().run_on_main_thread(move || {
            if let Some(splash) = app_fallback.get_webview_window(SPLASH_LABEL) {
                reveal_splash(&app_fallback, &splash);
            }
        });
    });

    Ok(splash)
}

fn create_main_window(app: &AppHandle) -> Result<WebviewWindow, String> {
    // Visible under the always-on-top splash so WebKit paints on Linux.
    let window = WebviewWindowBuilder::new(app, MAIN_LABEL, WebviewUrl::App("index.html".into()))
        .title("OpenTrading")
        .inner_size(1440.0, 900.0)
        .resizable(true)
        .visible(true)
        .background_color(SPLASH_BG)
        .build()
        .map_err(|e| e.to_string())?;
    if let Some(splash) = app.get_webview_window(SPLASH_LABEL) {
        if let Ok(Some(monitor)) = splash.current_monitor() {
            place_on_monitor(&window, &monitor);
        }
        let _ = splash.set_focus();
    }
    let _ = window.maximize();
    Ok(window)
}

fn close_splash(app: &AppHandle) {
    if let Some(splash) = app.get_webview_window(SPLASH_LABEL) {
        let _ = splash.close();
    }
}

fn focus_main_window(app: &AppHandle) {
    if let Some(main) = app.get_webview_window(MAIN_LABEL) {
        let _ = main.show();
        let _ = main.maximize();
        let _ = main.set_focus();
    }
}

fn wait_splash_min(splash_shown_at: Instant) {
    let elapsed = splash_shown_at.elapsed();
    let min = Duration::from_millis(SPLASH_MIN_DISPLAY_MS);
    if elapsed < min {
        thread::sleep(min - elapsed);
    }
}

fn arm_app_ready_waiter(app: &AppHandle) -> std::sync::mpsc::Receiver<()> {
    let (tx, rx) = std::sync::mpsc::channel();
    let state = app.state::<AppState>();
    if state.ready_early.swap(false, Ordering::SeqCst) {
        let _ = tx.send(());
        println!("[startup] app already signaled ready");
    }
    if let Ok(mut ready) = state.ready_tx.lock() {
        *ready = Some(tx);
    }
    rx
}

fn run_startup(app: AppHandle, paths: SidecarPaths) {
    let splash_shown_at = Instant::now();
    set_splash_status(&app, "Starting services…");

    let (mut manager, start_result) =
        start_all_sidecars(&paths, &|msg| set_splash_status(&app, msg));
    let wait_result = if start_result.is_ok() {
        wait_for_sidecars(&|msg| set_splash_status(&app, msg))
    } else {
        start_result
    };

    if let Err(err) = wait_result {
        eprintln!("[startup] {err}");
        set_splash_status(&app, "Some services failed to start — check logs");
        wait_splash_min(splash_shown_at);
        thread::sleep(Duration::from_secs(3));
    } else {
        wait_splash_min(splash_shown_at);
    }

    if let Ok(mut guard) = app.state::<AppState>().sidecars.lock() {
        *guard = Some(manager);
    } else {
        manager.kill_all();
    }

    let ready_rx = arm_app_ready_waiter(&app);

    let (ui_tx, ui_rx) = std::sync::mpsc::channel();
    let app_for_ui = app.clone();
    let _ = app.run_on_main_thread(move || {
        let result = create_main_window(&app_for_ui);
        if result.is_ok() {
            apply_splash_status(&app_for_ui, "Loading app…");
        }
        let _ = ui_tx.send(result);
    });
    match ui_rx.recv() {
        Ok(Err(err)) => {
            eprintln!("[startup] failed to create main window: {err}");
            return;
        }
        Err(err) => {
            eprintln!("[startup] main window create channel failed: {err}");
            return;
        }
        Ok(Ok(_)) => {}
    }

    match ready_rx.recv_timeout(Duration::from_millis(APP_READY_TIMEOUT_MS)) {
        Ok(()) => {
            println!(
                "[startup] app ready after {}s total",
                splash_shown_at.elapsed().as_secs()
            );
        }
        Err(_) => {
            eprintln!(
                "[startup] app-ready timeout after {}s — showing window anyway",
                splash_shown_at.elapsed().as_secs()
            );
        }
    }
    app.state::<AppState>()
        .ready_wait_done
        .store(true, Ordering::SeqCst);
    if let Ok(mut ready) = app.state::<AppState>().ready_tx.lock() {
        ready.take();
    }

    let app_show = app.clone();
    let _ = app.run_on_main_thread(move || {
        close_splash(&app_show);
        focus_main_window(&app_show);
        if let Err(err) = menu::install_application_menu(&app_show) {
            eprintln!("[startup] menu install failed: {err}");
        }
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppState {
            sidecars: Mutex::new(None),
            ready_tx: Mutex::new(None),
            ready_early: AtomicBool::new(false),
            ready_wait_done: AtomicBool::new(false),
            splash_dom_ready: AtomicBool::new(false),
            splash_revealed: AtomicBool::new(false),
            splash_pending_status: Mutex::new(None),
        })
        .invoke_handler(tauri::generate_handler![
            notify_app_ready,
            ai_chat::open_ai_chat_window_cmd
        ])
        .setup(move |app| {
            let handle = app.handle().clone();
            let paths = SidecarPaths::from_app(&handle)
                .map_err(|e| -> Box<dyn std::error::Error> { e.into() })?;
            if !paths.packaged {
                assert_angular_electron_build(&paths.repo_root)
                    .map_err(|e| -> Box<dyn std::error::Error> { e.into() })?;
            }
            create_splash(&handle, &paths)
                .map_err(|e| -> Box<dyn std::error::Error> { e.into() })?;
            thread::spawn(move || run_startup(handle, paths));
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app_handle, event| {
            if let tauri::RunEvent::Exit = event {
                if let Ok(mut guard) = app_handle.state::<AppState>().sidecars.lock() {
                    if let Some(mut manager) = guard.take() {
                        manager.kill_all();
                    }
                }
            }
        });
}
