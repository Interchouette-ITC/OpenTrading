#!/usr/bin/env node
// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Single Cypress entry for www-e2e — always Chrome (or Chromium via env).
 * Use from npm/nx/agent instead of bare `cypress run` (Electron default).
 *
 *   node apps/www-e2e/scripts/cypress/run.mjs
 *   node apps/www-e2e/scripts/cypress/run.mjs --spec src/e2e/sidebar/information/info-1-load-horizontal.cy.ts
 *
 * Env: WWW_E2E_BROWSER / CYPRESS_BROWSER = chrome|chromium|/abs/path
 *      CYPRESS_BASE_URL (default http://localhost:4200)
 */
import { spawnSync } from 'node:child_process';
import {
  resolveWwwE2eBrowserPath,
  wwwE2eProjectRoot,
} from '../browser-paths.mjs';

const projectRoot = wwwE2eProjectRoot();
const browserPath = resolveWwwE2eBrowserPath();
const baseUrl = process.env.CYPRESS_BASE_URL ?? 'http://localhost:4200';

const cleaned = [];
const rawArgs = process.argv.slice(2);
for (let i = 0; i < rawArgs.length; i += 1) {
  const a = rawArgs[i];
  if (a === '--browser') {
    i += 1;
    continue;
  }
  if (a.startsWith('--browser=')) {
    continue;
  }
  cleaned.push(a);
}

const args = [
  'cypress',
  'run',
  '--browser',
  browserPath,
  '--config',
  `baseUrl=${baseUrl}`,
  ...cleaned,
];

console.log(
  `[www-e2e] cypress run --browser ${browserPath} baseUrl=${baseUrl}`,
);

const result = spawnSync('npx', args, {
  cwd: projectRoot,
  stdio: 'inherit',
  env: {
    ...process.env,
    ELECTRON_RUN_AS_NODE: undefined,
  },
  shell: false,
});

process.exit(result.status ?? 1);
