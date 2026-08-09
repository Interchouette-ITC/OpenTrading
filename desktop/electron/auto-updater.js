// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

const { app, dialog } = require("electron");
const { autoUpdater } = require("electron-updater");

const STARTUP_CHECK_DELAY_MS = 10_000;

/** @type {boolean} */
let userInitiatedCheck = false;

/** @type {boolean} */
let downloadPromptVisible = false;

/** @type {NodeJS.Timeout | null} */
let startupCheckTimer = null;

function logUpdate(message) {
  console.log(`[auto-updater] ${message}`);
}

function showErrorDialog(title, message) {
  dialog.showMessageBox({
    type: "error",
    title,
    message,
    buttons: ["OK"],
  });
}

function wireAutoUpdaterEvents() {
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on("checking-for-update", () => {
    logUpdate("checking for update");
  });

  autoUpdater.on("update-available", (info) => {
    const version = info?.version ?? "unknown";
    logUpdate(`update available: ${version}`);
    if (downloadPromptVisible) {
      return;
    }
    downloadPromptVisible = true;
    dialog
      .showMessageBox({
        type: "info",
        title: "Update available",
        message: `OpenTrading ${version} is available.`,
        detail: "Download and install the update now?",
        buttons: ["Download", "Later"],
        defaultId: 0,
        cancelId: 1,
      })
      .then(({ response }) => {
        downloadPromptVisible = false;
        if (response === 0) {
          autoUpdater.downloadUpdate().catch((err) => {
            const message =
              err instanceof Error ? err.message : String(err ?? "unknown");
            logUpdate(`download failed: ${message}`);
            if (userInitiatedCheck) {
              showErrorDialog("Update failed", message);
            }
          });
        }
      })
      .catch(() => {
        downloadPromptVisible = false;
      });
  });

  autoUpdater.on("update-not-available", () => {
    logUpdate("update not available");
    if (userInitiatedCheck) {
      dialog.showMessageBox({
        type: "info",
        title: "No updates",
        message: "You are running the latest version.",
        buttons: ["OK"],
      });
    }
    userInitiatedCheck = false;
  });

  autoUpdater.on("download-progress", (progress) => {
    const percent = Math.round(progress?.percent ?? 0);
    logUpdate(`download progress: ${percent}%`);
  });

  autoUpdater.on("update-downloaded", (info) => {
    const version = info?.version ?? "unknown";
    logUpdate(`update downloaded: ${version}`);
    dialog
      .showMessageBox({
        type: "info",
        title: "Update ready",
        message: `OpenTrading ${version} has been downloaded.`,
        detail: "Restart the app to install the update.",
        buttons: ["Restart now", "Later"],
        defaultId: 0,
        cancelId: 1,
      })
      .then(({ response }) => {
        if (response === 0) {
          autoUpdater.quitAndInstall();
        }
      })
      .catch((err) => {
        logUpdate(
          `restart prompt failed: ${err instanceof Error ? err.message : err}`,
        );
      });
    userInitiatedCheck = false;
  });

  autoUpdater.on("error", (err) => {
    const message =
      err instanceof Error ? err.message : String(err ?? "unknown");
    logUpdate(`error: ${message}`);
    if (userInitiatedCheck) {
      showErrorDialog("Update check failed", message);
    }
    userInitiatedCheck = false;
  });
}

/**
 * @param {{ userInitiated?: boolean }} [options]
 */
function checkForUpdates(options = {}) {
  if (!app.isPackaged) {
    if (options.userInitiated) {
      dialog.showMessageBox({
        type: "info",
        title: "Updates",
        message: "Updates are only checked in packaged builds.",
        buttons: ["OK"],
      });
    }
    return;
  }

  userInitiatedCheck = Boolean(options.userInitiated);
  autoUpdater.checkForUpdates().catch((err) => {
    const message =
      err instanceof Error ? err.message : String(err ?? "unknown");
    logUpdate(`check failed: ${message}`);
    if (userInitiatedCheck) {
      showErrorDialog("Update check failed", message);
    }
    userInitiatedCheck = false;
  });
}

function scheduleStartupCheck() {
  if (!app.isPackaged) {
    return;
  }
  if (startupCheckTimer) {
    clearTimeout(startupCheckTimer);
  }
  wireAutoUpdaterEvents();
  startupCheckTimer = setTimeout(() => {
    startupCheckTimer = null;
    checkForUpdates({ userInitiated: false });
  }, STARTUP_CHECK_DELAY_MS);
}

module.exports = {
  checkForUpdates,
  scheduleStartupCheck,
};
