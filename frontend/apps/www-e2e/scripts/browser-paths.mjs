// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Host browser binaries + shared viewport / window geometry for www-e2e
 * (Cypress). Default browser is Google Chrome; Chromium via env.
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const geometry = require('../e2e-geometry.json');

export const GOOGLE_CHROME_PATH =
  process.env.WWW_E2E_CHROME_PATH ?? '/usr/bin/google-chrome';

export const CHROMIUM_PATH =
  process.env.WWW_E2E_CHROMIUM_PATH ?? '/usr/bin/chromium';

/** Dual-monitor landscape chrome (matches Cypress visitSidebar default). */
export const VIEWPORT_HORIZONTAL = Object.freeze({
  width: geometry.viewportHorizontal.width,
  height: geometry.viewportHorizontal.height,
});

/** Dual-monitor portrait chrome. */
export const VIEWPORT_VERTICAL = Object.freeze({
  width: geometry.viewportVertical.width,
  height: geometry.viewportVertical.height,
});

/**
 * Headless browser window — must cover VIEWPORT_VERTICAL height + Chrome chrome
 * (~100px) or screenshots clip below cy.viewport.
 */
export const BROWSER_WINDOW = Object.freeze({
  width: geometry.browserWindow.width,
  height: geometry.browserWindow.height,
});

/**
 * Resolves which binary Cypress should launch.
 * - Default / `chrome` → `/usr/bin/google-chrome`
 * - `chromium` → `/usr/bin/chromium`
 * - absolute path → that path
 *
 * Override via `CYPRESS_BROWSER` or `WWW_E2E_BROWSER`.
 */
export function resolveWwwE2eBrowserPath(
  browserEnv = process.env.CYPRESS_BROWSER ??
    process.env.WWW_E2E_BROWSER ??
    'chrome',
) {
  const raw = String(browserEnv).trim();
  if (raw.startsWith('/')) {
    return raw;
  }
  if (raw === 'chromium' || raw === 'chromium-browser') {
    return CHROMIUM_PATH;
  }
  if (raw === 'electron') {
    throw new Error(
      'www-e2e forbids Electron (wrong screenshot size). Use chrome (default) or chromium via WWW_E2E_BROWSER=chromium / CYPRESS_BROWSER=chromium.',
    );
  }
  return GOOGLE_CHROME_PATH;
}

/** True when Electron is explicitly allowed (escape hatch only). */
export function isWwwE2eElectronAllowed() {
  const raw =
    process.env.WWW_E2E_ALLOW_ELECTRON ?? process.env.CYPRESS_allowElectron;
  return raw === '1' || raw === 'true';
}

export function wwwE2eProjectRoot() {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
}
