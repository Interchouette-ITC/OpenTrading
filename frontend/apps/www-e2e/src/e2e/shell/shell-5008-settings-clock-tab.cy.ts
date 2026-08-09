// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * shell-5008 — Settings Clock tab persist.
 */

import {
  clickTopbarMenuItem,
  openTopbarBrandMenu,
  visitShellHome,
} from '../../support/shell';
import { DISPLAY_SETTINGS_KEY } from '../../support/theme';

const CLOCK_TAB = '#app-settings-tab-clock';
const CLOCK_PANEL = '#app-settings-panel-clock';

describe('shell / shell-5008 settings Clock tab', () => {
  it('opens Clock tab and persists local mode', () => {
    visitShellHome();
    openTopbarBrandMenu();
    clickTopbarMenuItem('Settings');
    cy.get(CLOCK_TAB).should('be.visible').click();
    cy.get(CLOCK_PANEL).should('be.visible');
    cy.get(`${CLOCK_PANEL} input[value="local"]`)
      .should('exist')
      .check({ force: true });
    cy.window().should((win) => {
      const raw = win.localStorage.getItem(DISPLAY_SETTINGS_KEY);
      expect(raw, 'display settings').to.be.a('string');
      const parsed = JSON.parse(raw as string) as { clockMode?: string };
      expect(parsed.clockMode, 'clockMode').to.eq('local');
    });
  });
});
