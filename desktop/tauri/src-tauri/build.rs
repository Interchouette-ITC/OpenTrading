// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

fn main() {
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&["notify_app_ready", "open_ai_chat_window_cmd"]),
    ))
    .expect("failed to run tauri-build");
}
