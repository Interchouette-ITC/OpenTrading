// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }
  return /Mac|iPod|iPhone|iPad/.test(navigator.platform);
}

/** Formats an Electron-style accelerator for display in the in-app menu. */
export function formatMenuShortcut(accelerator: string): string {
  if (isMacPlatform()) {
    return accelerator
      .replace(/CmdOrCtrl\+/g, '⌘')
      .replace(/Ctrl\+/g, '⌘')
      .replace(/Shift\+/g, '⇧')
      .replace(/Alt\+/g, '⌥');
  }
  return accelerator.replace(/CmdOrCtrl\+/g, 'Ctrl+');
}
