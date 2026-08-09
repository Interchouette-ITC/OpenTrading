// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * shell-5010 — topbar theme toggle ↔ data-theme.
 */

import { visitShellHome } from '../../support/shell';
import { seedDisplaySettings } from '../../support/theme';

describe('shell / shell-5010 topbar theme toggle', () => {
  it('toggles document data-theme via topbar button', () => {
    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.removeItem('chart-interval');
        seedDisplaySettings(win, { themeMode: 'light' });
      },
    });
    cy.closeDisclaimer();

    cy.document().should((doc) => {
      expect(doc.documentElement.getAttribute('data-theme')).to.eq('light');
    });
    cy.get('button[aria-label="Switch to dark theme"]')
      .should('be.visible')
      .click();
    cy.document().should((doc) => {
      expect(doc.documentElement.getAttribute('data-theme')).to.eq('dark');
    });
    cy.get('button[aria-label="Switch to light theme"]')
      .should('be.visible')
      .click();
    cy.document().should((doc) => {
      expect(doc.documentElement.getAttribute('data-theme')).to.eq('light');
    });
  });
});
