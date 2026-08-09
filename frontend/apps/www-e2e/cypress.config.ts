// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { nxE2EPreset } from '@nx/cypress/plugins/cypress-preset';
import { defineConfig } from 'cypress';

/** Host hybrid www (`npm run start:www`). Prefer for day-to-day e2e. */
const HOST_WWW_BASE_URL = 'http://localhost:4200';

/** Docker all-in-one www (`make docker-run-dev-detached`). Clean unified boot. */
const DOCKER_WWW_BASE_URL = 'http://localhost:8080';

const baseUrl = process.env['CYPRESS_BASE_URL'] ?? HOST_WWW_BASE_URL;

// Lazy require — geometry shared with Playwright / scripts/cypress (e2e-geometry.json).
const e2eGeometry = require('./e2e-geometry.json') as {
  viewportHorizontal: { width: number; height: number };
  browserWindow: { width: number; height: number };
};

const preset = nxE2EPreset(__filename, {
  cypressDir: 'src',
  ciBaseUrl: DOCKER_WWW_BASE_URL,
});

const SIDEBAR_GROUPS = new Set(['Info', 'OB', 'List', 'Alerts']);
const KEPT_SCREENSHOT_DIRS = new Set([
  'Info',
  'OB',
  'List',
  'Alerts',
  'Failures',
]);

function nodeFsPath(): {
  path: typeof import('node:path');
  fs: typeof import('node:fs');
} {
  // Lazy require — Nx graph load must not import node:path at top level.
  const path = require('node:path') as typeof import('node:path');
  const fs = require('node:fs') as typeof import('node:fs');
  return { path, fs };
}

/** True when `raw` is a truthy liveMarkets flag. */
function isTruthyFlag(raw: unknown): boolean {
  return raw === true || raw === 1 || raw === '1' || raw === 'true';
}

/**
 * Remove every `*.cy.ts` nest under screenshots and prune empty parents
 * (except `Info` / `OB` / `List` / `Alerts` / `Failures`).
 */
function purgeSpecScreenshotNests(screenshotsFolder: string): void {
  const { path, fs } = nodeFsPath();

  const walk = (dir: string): void => {
    let entries: import('node:fs').Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      const full = path.join(dir, ent.name);
      if (!ent.isDirectory()) {
        continue;
      }
      if (/\.cy\.ts$/i.test(ent.name)) {
        fs.rmSync(full, { recursive: true, force: true });
        continue;
      }
      walk(full);
      // Drop empty leftover trees (e.g. screenshots/sidebar/information/).
      try {
        const left = fs.readdirSync(full);
        if (left.length === 0 && !KEPT_SCREENSHOT_DIRS.has(ent.name)) {
          fs.rmdirSync(full);
        }
      } catch {
        /* ignore */
      }
    }
  };

  walk(screenshotsFolder);
}

/**
 * Move a PNG into `dest`, replacing any prior file at that path.
 */
function movePng(src: string, dest: string): void {
  const { path, fs } = nodeFsPath();
  if (path.resolve(src) === path.resolve(dest)) {
    return;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  try {
    if (fs.existsSync(src)) {
      if (fs.existsSync(dest)) {
        fs.unlinkSync(dest);
      }
      fs.renameSync(src, dest);
    }
  } catch {
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, dest);
      try {
        fs.unlinkSync(src);
      } catch {
        /* ignore */
      }
    }
  }
}

/**
 * Route shots into flat `screenshots/{Info|OB|List|Alerts}/<stem>.cy.png`
 * (Failures keep `<id>.png`). Never leave Cypress default `*.cy.ts/` nests.
 */
function flattenScreenshot(
  details: Cypress.ScreenshotDetails,
  screenshotsFolder: string | undefined,
): Cypress.ScreenshotDetails | void {
  const { path } = nodeFsPath();

  if (!screenshotsFolder || !details.path) {
    return details;
  }

  const base = path.basename(details.path, '.png');
  const name = details.name ?? '';
  let group: string | null = null;
  let id = base;

  const tagged =
    /^(Info|OB|List|Alerts)(?:[/\\]|--)(.+)$/.exec(name) ??
    /^(Info|OB|List|Alerts)--(.+)$/.exec(base);
  if (tagged) {
    group = tagged[1];
    id = tagged[2];
  } else if (/[/\\](Info|OB|List|Alerts)[/\\]/.test(details.path)) {
    const fromPath =
      /[/\\](Info|OB|List|Alerts)[/\\]([^/\\]+?)(?:\.cy)?\.png$/.exec(
        details.path,
      );
    if (fromPath) {
      group = fromPath[1];
      id = fromPath[2];
    }
  } else if (/^info[-_]/.test(base) || /^\d{2}-info-/.test(base)) {
    group = 'Info';
  } else if (/^(ob|order-book)[-_]/.test(base)) {
    group = 'OB';
  } else if (/^list[-_]/.test(base)) {
    group = 'List';
  } else if (/^alerts?[-_]/.test(base) || /^\d{4}-alerts-/.test(base)) {
    group = 'Alerts';
  } else if (/\(failed\)/i.test(base) || details.testFailure) {
    group = 'Failures';
    // Prefer stable id from spec + title when available.
    const specBase = path.basename(details.specName ?? '', '.ts');
    const clean = base
      .replace(/\s*\(failed\)\s*/gi, '')
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 120);
    id = specBase
      ? `${specBase.replace(/\.cy$/, '')}--${clean || 'failed'}`
      : clean || 'failed';
  }

  if (!group || (group !== 'Failures' && !SIDEBAR_GROUPS.has(group))) {
    purgeSpecScreenshotNests(screenshotsFolder);
    return details;
  }

  const fileName =
    group === 'Failures' ? `${id}.png` : `${id.replace(/\.cy$/, '')}.cy.png`;
  const dest = path.join(screenshotsFolder, group, fileName);
  movePng(details.path, dest);
  purgeSpecScreenshotNests(screenshotsFolder);

  return { ...details, path: dest, name: `${group}/${id}` };
}

/** Resolve liveMarkets from env / CYPRESS_* into a boolean for expose. */
function resolveLiveMarkets(config: Cypress.PluginConfigOptions): boolean {
  const fromEnv = config.env?.['liveMarkets'];
  if (fromEnv !== undefined && fromEnv !== null && fromEnv !== '') {
    return isTruthyFlag(fromEnv);
  }
  return isTruthyFlag(process.env['CYPRESS_liveMarkets']);
}

/** Screenshots folder path when configured as a string. */
function screenshotsDir(
  folder: Cypress.PluginConfigOptions['screenshotsFolder'],
): string | undefined {
  return typeof folder === 'string' ? folder : undefined;
}

export default defineConfig({
  allowCypressEnv: false,
  // Keep prior group PNGs across `cypress run` / per-group npm scripts.
  trashAssetsBeforeRuns: false,
  expose: {
    liveMarkets: false,
    allowElectron: false,
  },
  e2e: {
    ...preset,
    baseUrl,
    // Match dual-monitor horizontal default; specs override via cy.viewport.
    viewportWidth: e2eGeometry.viewportHorizontal.width,
    viewportHeight: e2eGeometry.viewportHorizontal.height,
    // Legacy mega-specs — excluded until rewritten under sidebar/{list,order-book,information}/.
    excludeSpecPattern: ['**/sidebar/_legacy/**'],
    // Prefer scripts/cypress/run.mjs (Chrome default). Override: WWW_E2E_BROWSER=chromium.
    defaultCommandTimeout: 4_000,
    requestTimeout: 15_000,
    responseTimeout: 15_000,
    pageLoadTimeout: 30_000,
    env: {
      /**
       * When true/`1`, skip `/api/markets/**` stubs (real Nest→exchange HTTP).
       * Bridged into `expose.liveMarkets` in setupNodeEvents.
       * Override: CYPRESS_liveMarkets=1 or --env liveMarkets=1
       */
      liveMarkets: false,
    },
    async setupNodeEvents(on, config) {
      const presetSetup = preset.setupNodeEvents;
      if (typeof presetSetup === 'function') {
        await presetSetup(on, config);
      }

      config.expose = {
        ...(config.expose ?? {}),
        liveMarkets: resolveLiveMarkets(config),
        allowElectron: isTruthyFlag(
          process.env['WWW_E2E_ALLOW_ELECTRON'] ??
            process.env['CYPRESS_allowElectron'] ??
            config.env?.['allowElectron'],
        ),
      };

      // Screenshot size follows the browser *window* (e2e-geometry.json), not
      // only cy.viewport. Electron is rejected in support/e2e.ts unless allowed;
      // prefs below are escape-hatch only.
      on('before:browser:launch', (browser, launchOptions) => {
        const width = e2eGeometry.browserWindow.width;
        const height = e2eGeometry.browserWindow.height;

        if (browser.name === 'electron') {
          launchOptions.preferences = {
            ...launchOptions.preferences,
            width,
            height,
          };
          return launchOptions;
        }

        const isChromeFamily =
          browser.family === 'chromium' && browser.name !== 'electron';
        if (isChromeFamily) {
          launchOptions.args.push(`--window-size=${width},${height}`);
          launchOptions.args.push('--force-device-scale-factor=1');
        }
        return launchOptions;
      });
      on('after:screenshot', (details) =>
        flattenScreenshot(details, screenshotsDir(config.screenshotsFolder)),
      );
      on('after:run', () => {
        const dir = screenshotsDir(config.screenshotsFolder);
        if (dir) {
          purgeSpecScreenshotNests(dir);
        }
      });
      return config;
    },
  },
});
