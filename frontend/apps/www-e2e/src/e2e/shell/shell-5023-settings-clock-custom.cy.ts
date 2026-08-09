// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * shell-5023 — Settings Clock Custom + timezone persists.
 */

import {
  clickTopbarMenuItem,
  openTopbarBrandMenu,
  visitShellHome,
} from '../../support/shell';
import { DISPLAY_SETTINGS_KEY } from '../../support/theme';

const CLOCK_TAB = '#app-settings-tab-clock';
const CLOCK_PANEL = '#app-settings-panel-clock';

describe('shell / shell-5023 settings clock custom', () => {
  it('persists custom timezone across reload', () => {
    visitShellHome();
    openTopbarBrandMenu();
    clickTopbarMenuItem('Settings');
    cy.get(CLOCK_TAB).should('be.visible').click();
    cy.get(CLOCK_PANEL).should('be.visible');
    cy.contains(`${CLOCK_PANEL} .app-settings__radio`, 'Custom timezone')
      .should('be.visible')
      .click();
    cy.get('#app-settings-clock-timezone', { timeout: 10_000 })
      .should('be.visible')
      .clear()
      .type('Europe/Paris');
    cy.window().should((win) => {
      const parsed = JSON.parse(
        win.localStorage.getItem(DISPLAY_SETTINGS_KEY) as string,
      ) as { clockMode?: string; clockTimeZone?: string };
      expect(parsed.clockMode).to.eq('custom');
      expect(parsed.clockTimeZone).to.eq('Europe/Paris');
    });

    cy.reload();
    cy.closeDisclaimer();
    cy.window().should((win) => {
      const parsed = JSON.parse(
        win.localStorage.getItem(DISPLAY_SETTINGS_KEY) as string,
      ) as { clockMode?: string; clockTimeZone?: string };
      expect(parsed.clockMode).to.eq('custom');
      expect(parsed.clockTimeZone).to.eq('Europe/Paris');
    });
  });
});
