// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Scenario shot helpers — write PNGs under apps/www-scenarios/screenshots/.
 * No asserts.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { screenshotsDir } from './geometry';

/**
 * Writes `{stem}.pw.png` after a short settle.
 * Twin of Cypress `Info|OB|List/{stem}.cy.png` — same stem, different suffix.
 */
export async function shotScenario(page: Page, stem: string): Promise<void> {
  await page.waitForTimeout(1000);
  const dir = screenshotsDir();
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${stem}.pw.png`);
  await page.screenshot({ path: file, type: 'png', scale: 'css' });
}
