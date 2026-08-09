// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** IPC channel: main → renderer menu action payload `{ action: string }`. */
const MENU_ACTION_CHANNEL = "menu:action";

/** DOM event name used as a renderer fallback when IPC races app bootstrap. */
const MENU_DOM_EVENT = "opentrading-menu";

/** @typedef {'legal' | 'feedback' | 'about' | 'supportDevelopment' | 'addSection' | 'addSymbol' | 'screenshot' | 'llmSettings' | 'precomputeConfig' | 'alertSounds'} MenuActionId */

/** Keep in sync with electron-desktop.types.ts ElectronMenuActionId. */
const MENU_ACTION_IDS = [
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
];

module.exports = {
  MENU_ACTION_CHANNEL,
  MENU_DOM_EVENT,
  MENU_ACTION_IDS,
};
