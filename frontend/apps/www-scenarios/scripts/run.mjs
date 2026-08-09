#!/usr/bin/env node
// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Runs Playwright scenarios (www-scenarios). Forwards args to playwright test.
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const project = path.resolve(here, '..');
const frontend = path.resolve(project, '../..');
const playwrightCli = path.join(
  frontend,
  'node_modules',
  '@playwright',
  'test',
  'cli.js',
);

const extra = process.argv.slice(2);
const result = spawnSync(
  process.execPath,
  [
    playwrightCli,
    'test',
    `-c`,
    path.join(project, 'playwright.config.ts'),
    ...extra,
  ],
  {
    cwd: project,
    stdio: 'inherit',
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '',
    },
  },
);

process.exit(result.status ?? 1);
