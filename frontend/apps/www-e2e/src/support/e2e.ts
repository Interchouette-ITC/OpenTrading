// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

// ***********************************************************
// Cypress support file — loaded before every www-e2e spec.
// ***********************************************************

import './commands';
import 'cypress-real-events';
import {
  applyDefaultMarketStubsForSpec,
  stubMarketUpstreamApis,
} from './market-api-stub';
import { installMarketWsStub } from './market-ws-stub';

export { applyDefaultMarketStubsForSpec, stubMarketUpstreamApis };

/**
 * Default market REST stubs (see `market-api-stub.ts`).
 * Disable all: CYPRESS_liveMarkets=1
 */
beforeEach(() => {
  applyDefaultMarketStubsForSpec();
});

/** Fake `/trading` WebSockets on every page load (visit + reload). */
Cypress.on('window:before:load', (win) => {
  installMarketWsStub(win);
});

/**
 * Forbid Electron unless allowElectron is exposed — Electron ignores Chrome
 * window-size and yields ~1280×720 crops (missing sidebar). MCP must pass
 * browser: "chrome" (or "chromium").
 */
before(() => {
  const allowElectron = Cypress.expose('allowElectron') === true;
  if (Cypress.browser.name === 'electron' && !allowElectron) {
    throw new Error(
      'www-e2e forbids Electron (wrong screenshot / viewport size). ' +
        'Use Chrome: npm run e2e:www:* / node apps/www-e2e/scripts/cypress/run.mjs / ' +
        'nx e2e www-e2e. MCP cypress_run: set browser to "chrome" (or "chromium"). ' +
        'Escape hatch: WWW_E2E_ALLOW_ELECTRON=1.',
    );
  }
});
