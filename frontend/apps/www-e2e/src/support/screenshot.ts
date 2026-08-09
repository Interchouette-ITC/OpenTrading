// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { waitLoadSettled } from './chart-dump';
import { visitShellHome } from './shell';

/** Opens the screenshot modal from the topbar camera. */
export function openScreenshotModalFromTopbar(): void {
  cy.get('button[aria-label="Screenshot charts"]').should('be.visible').click();
  cy.contains('.modal-title', /Screenshot/i).should('exist');
}

/** Clicks Capture in the screenshot modal. */
export function clickScreenshotCapture(): void {
  cy.contains('.app-modal__btn--primary', 'Capture')
    .should('exist')
    .click({ force: true });
}

/** Visits home, waits first chart settle, then opens screenshots. */
export function visitAndOpenScreenshots(): void {
  visitShellHome();
  waitLoadSettled(':1d:', 'before screenshots');
  openScreenshotModalFromTopbar();
}
