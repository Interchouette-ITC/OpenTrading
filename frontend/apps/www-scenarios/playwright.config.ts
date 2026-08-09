// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Playwright scenarios (no asserts) — twins of www-e2e Cypress tests.
 * Geometry: apps/www-e2e/e2e-geometry.json. Shots → apps/www-scenarios/screenshots/.
 */
import { defineConfig } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const geometry = require('../www-e2e/e2e-geometry.json');
const appRoot = path.dirname(fileURLToPath(import.meta.url));
const chrome =
  process.env.WWW_E2E_CHROME_PATH ??
  process.env.WWW_SCENARIO_CHROME_PATH ??
  '/usr/bin/google-chrome';
const chromium = process.env.WWW_E2E_CHROMIUM_PATH ?? '/usr/bin/chromium';
const useChromium =
  (process.env.WWW_E2E_BROWSER ??
    process.env.WWW_SCENARIO_BROWSER ??
    'chrome') === 'chromium';

export default defineConfig({
  testDir: './src',
  testMatch: '**/*.scenario.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 1 },
  reporter: [['list']],
  use: {
    baseURL: process.env.WWW_SCENARIO_BASE_URL ?? 'http://localhost:4200',
    headless: true,
    locale: 'en-US',
    viewport: {
      width: geometry.viewportHorizontal.width,
      height: geometry.viewportHorizontal.height,
    },
    launchOptions: {
      executablePath: useChromium ? chromium : chrome,
      args: [
        `--window-size=${geometry.browserWindow.width},${geometry.browserWindow.height}`,
        '--lang=en-US',
        '--disable-session-crashed-bubble',
        '--hide-crash-restore-bubble',
      ],
    },
  },
  outputDir: path.join(appRoot, 'screenshots/.pw-output'),
});
