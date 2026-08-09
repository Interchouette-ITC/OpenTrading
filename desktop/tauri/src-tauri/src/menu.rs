// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Native application menu (File / Edit / View / Help) and menu-action events.

use tauri::menu::{Menu, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder};
use tauri::{AppHandle, Emitter, Manager};

use crate::ai_chat::open_ai_chat_window;

const MENU_ACTION_EVENT: &str = "menu-action";
const MENU_DOM_EVENT: &str = "opentrading-menu";

/// Menu item ids that map 1:1 to Angular menu actions / shell commands.
const ACTION_IDS: &[&str] = &[
    "legal",
    "feedback",
    "about",
    "supportDevelopment",
    "addSection",
    "addSymbol",
    "screenshot",
    "llmSettings",
    "precomputeConfig",
    "alertSounds",
    "openAiChat",
    "checkForUpdates",
    "quit",
    "reload",
    "forceReload",
    "toggleDevtools",
    "resetZoom",
    "zoomIn",
    "zoomOut",
];

fn focused_webview(app: &AppHandle) -> Option<tauri::WebviewWindow> {
    app.webview_windows()
        .into_values()
        .find(|w| w.is_focused().unwrap_or(false))
}

fn emit_menu_action(app: &AppHandle, action: &str) {
    let payload = serde_json::json!({ "action": action });
    let _ = app.emit(MENU_ACTION_EVENT, payload);

    let script = format!(
        r#"window.dispatchEvent(new CustomEvent({event},{{detail:{{action:{action}}}}}));"#,
        event = serde_json::to_string(MENU_DOM_EVENT).unwrap_or_else(|_| "\"\"".into()),
        action = serde_json::to_string(action).unwrap_or_else(|_| "\"\"".into()),
    );

    for label in ["main", "ai-chat"] {
        if let Some(win) = app.get_webview_window(label) {
            let _ = win.eval(&script);
        }
    }
}

fn handle_menu_id(app: &AppHandle, id: &str) {
    match id {
        "openAiChat" => {
            if let Err(err) = open_ai_chat_window(app) {
                eprintln!("[menu] open AI chat failed: {err}");
            }
        }
        "checkForUpdates" => {
            crate::updater::open_releases_page();
        }
        "quit" => {
            app.exit(0);
        }
        "reload" => {
            if let Some(win) = focused_webview(app) {
                let _ = win.eval("window.location.reload()");
            }
        }
        "forceReload" => {
            if let Some(win) = focused_webview(app) {
                let _ = win.eval("window.location.reload()");
            }
        }
        "toggleDevtools" =>
        {
            #[cfg(debug_assertions)]
            if let Some(win) = focused_webview(app) {
                if win.is_devtools_open() {
                    win.close_devtools();
                } else {
                    win.open_devtools();
                }
            }
        }
        "resetZoom" => {
            if let Some(win) = focused_webview(app) {
                let _ = win.eval("document.body.style.zoom='1'");
            }
        }
        "zoomIn" => {
            if let Some(win) = focused_webview(app) {
                let _ = win.eval(
                    "document.body.style.zoom=String((parseFloat(document.body.style.zoom||'1')||1)+0.1)",
                );
            }
        }
        "zoomOut" => {
            if let Some(win) = focused_webview(app) {
                let _ = win.eval(
                    "document.body.style.zoom=String(Math.max(0.5,(parseFloat(document.body.style.zoom||'1')||1)-0.1))",
                );
            }
        }
        action if ACTION_IDS.contains(&action) => {
            emit_menu_action(app, action);
        }
        _ => {}
    }
}

/// Builds and installs the application menu; registers click handlers.
pub fn install_application_menu(app: &AppHandle) -> tauri::Result<()> {
    let open_ai = MenuItemBuilder::with_id("openAiChat", "Open AI Chat")
        .accelerator("CmdOrCtrl+Shift+A")
        .build(app)?;
    let add_section = MenuItemBuilder::with_id("addSection", "Add Section")
        .accelerator("CmdOrCtrl+Shift+N")
        .build(app)?;
    let add_symbol = MenuItemBuilder::with_id("addSymbol", "Add Symbol")
        .accelerator("CmdOrCtrl+Shift+W")
        .build(app)?;
    let screenshot = MenuItemBuilder::with_id("screenshot", "Screenshots")
        .accelerator("CmdOrCtrl+Shift+P")
        .build(app)?;
    let llm_settings = MenuItemBuilder::with_id("llmSettings", "LLM Settings")
        .accelerator("CmdOrCtrl+Shift+L")
        .build(app)?;
    let precompute = MenuItemBuilder::with_id("precomputeConfig", "Configure Precomputed Data")
        .accelerator("CmdOrCtrl+Shift+D")
        .build(app)?;
    let alert_sounds = MenuItemBuilder::with_id("alertSounds", "Alert Sounds").build(app)?;
    let quit = MenuItemBuilder::with_id("quit", "Quit")
        .accelerator("CmdOrCtrl+Q")
        .build(app)?;

    let mut file = SubmenuBuilder::new(app, "File")
        .item(&open_ai)
        .separator()
        .item(&add_section)
        .item(&add_symbol)
        .item(&screenshot)
        .separator()
        .item(&llm_settings)
        .item(&precompute)
        .item(&alert_sounds);

    if !cfg!(target_os = "macos") {
        file = file.separator().item(&quit);
    }
    let file = file.build()?;

    let edit = SubmenuBuilder::new(app, "Edit")
        .item(&PredefinedMenuItem::undo(app, None)?)
        .item(&PredefinedMenuItem::redo(app, None)?)
        .separator()
        .item(&PredefinedMenuItem::cut(app, None)?)
        .item(&PredefinedMenuItem::copy(app, None)?)
        .item(&PredefinedMenuItem::paste(app, None)?)
        .item(&PredefinedMenuItem::select_all(app, None)?)
        .build()?;

    let reset_zoom = MenuItemBuilder::with_id("resetZoom", "Actual Size")
        .accelerator("CmdOrCtrl+0")
        .build(app)?;
    let zoom_in = MenuItemBuilder::with_id("zoomIn", "Zoom In")
        .accelerator("CmdOrCtrl+Plus")
        .build(app)?;
    let zoom_out = MenuItemBuilder::with_id("zoomOut", "Zoom Out")
        .accelerator("CmdOrCtrl+-")
        .build(app)?;

    let mut view = SubmenuBuilder::new(app, "View")
        .item(&reset_zoom)
        .item(&zoom_in)
        .item(&zoom_out)
        .separator()
        .item(&PredefinedMenuItem::fullscreen(app, None)?);

    if cfg!(debug_assertions) {
        let reload = MenuItemBuilder::with_id("reload", "Reload")
            .accelerator("CmdOrCtrl+R")
            .build(app)?;
        let force_reload = MenuItemBuilder::with_id("forceReload", "Force Reload")
            .accelerator("CmdOrCtrl+Shift+R")
            .build(app)?;
        let devtools = MenuItemBuilder::with_id("toggleDevtools", "Toggle Developer Tools")
            .accelerator("CmdOrCtrl+Shift+I")
            .build(app)?;
        view = view
            .separator()
            .item(&reload)
            .item(&force_reload)
            .item(&devtools);
    }
    let view = view.build()?;

    let legal = MenuItemBuilder::with_id("legal", "Risk Disclaimer and Privacy").build(app)?;
    let feedback = MenuItemBuilder::with_id("feedback", "Send Feedback").build(app)?;
    let check_updates =
        MenuItemBuilder::with_id("checkForUpdates", "Check for Updates").build(app)?;
    let about = MenuItemBuilder::with_id("about", "About OpenTrading").build(app)?;
    let help = SubmenuBuilder::new(app, "Help")
        .item(&legal)
        .item(&feedback)
        .item(&check_updates)
        .item(&about)
        .build()?;

    let menu = Menu::with_items(app, &[&file, &edit, &view, &help])?;
    // Attach to the main window only — app.set_menu would also put a menubar on splash.
    if let Some(main) = app.get_webview_window("main") {
        main.set_menu(menu)?;
    } else {
        app.set_menu(menu)?;
    }

    app.on_menu_event(|app, event| {
        handle_menu_id(app, event.id().as_ref());
    });

    Ok(())
}
