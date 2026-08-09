// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

const { contextBridge, ipcRenderer } = require("electron");
const { MENU_ACTION_CHANNEL, MENU_ACTION_IDS } = require("./menu-channels");

const APP_READY_CHANNEL = "app-ready";

/** @typedef {import('./menu-channels').MenuActionId} MenuActionId */
/** @typedef {(action: MenuActionId) => void} MenuActionListener */

/** @type {MenuActionListener | null} */
let menuActionListener = null;

/** @type {MenuActionId[]} */
const pendingMenuActions = [];

/** @param {string} action */
function isMenuActionId(action) {
  return MENU_ACTION_IDS.includes(action);
}

/**
 * @param {MenuActionId} action
 */
function dispatchMenuAction(action) {
  if (typeof menuActionListener === "function") {
    menuActionListener(action);
    return;
  }
  pendingMenuActions.push(action);
}

ipcRenderer.on(MENU_ACTION_CHANNEL, (_event, payload) => {
  const action = payload?.action;
  if (typeof action === "string" && isMenuActionId(action)) {
    dispatchMenuAction(action);
  }
});

contextBridge.exposeInMainWorld("openTradingDesktop", {
  platform: process.platform,
  onMenuAction: (listener) => {
    menuActionListener = listener;
    while (pendingMenuActions.length > 0) {
      const action = pendingMenuActions.shift();
      if (action && isMenuActionId(action)) {
        listener(action);
      }
    }
    return () => {
      if (menuActionListener === listener) {
        menuActionListener = null;
      }
    };
  },
  notifyAppReady: () => {
    ipcRenderer.send(APP_READY_CHANNEL);
  },
});
