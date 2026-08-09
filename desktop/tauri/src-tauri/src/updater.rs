// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Desktop update check (Phase 4 scaffold).
//!
//! Electron uses `electron-updater` against GitHub Releases. Full
//! `tauri-plugin-updater` needs a signing pubkey + `latest.json` on the same
//! release tag (Tauri-named assets only). Until keys exist, Help → Check for
//! Updates opens the releases page (same feed Electron publishes to).

use std::process::Command;

const RELEASES_URL: &str = "https://github.com/Interchouette-ITC/open-trading/releases";

/// Opens the GitHub Releases page for manual / interim update discovery.
pub fn open_releases_page() {
    println!("[updater] Opening {RELEASES_URL} (tauri-plugin-updater signing TBD)");
    let result = if cfg!(target_os = "windows") {
        Command::new("cmd")
            .args(["/C", "start", "", RELEASES_URL])
            .spawn()
    } else if cfg!(target_os = "macos") {
        Command::new("open").arg(RELEASES_URL).spawn()
    } else {
        Command::new("xdg-open").arg(RELEASES_URL).spawn()
    };
    if let Err(err) = result {
        eprintln!("[updater] Failed to open releases page: {err}");
    }
}
