// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Shared geometry with www-e2e (e2e-geometry.json).
 */
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const geometry = require('../../../www-e2e/e2e-geometry.json');

export const VIEWPORT_HORIZONTAL = Object.freeze({
  width: geometry.viewportHorizontal.width as number,
  height: geometry.viewportHorizontal.height as number,
});

export const VIEWPORT_VERTICAL = Object.freeze({
  width: geometry.viewportVertical.width as number,
  height: geometry.viewportVertical.height as number,
});

export const BROWSER_WINDOW = Object.freeze({
  width: geometry.browserWindow.width as number,
  height: geometry.browserWindow.height as number,
});

/** Absolute path to Playwright PNG home (gitignored under this app). */
export function screenshotsDir(): string {
  return path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../screenshots',
  );
}
