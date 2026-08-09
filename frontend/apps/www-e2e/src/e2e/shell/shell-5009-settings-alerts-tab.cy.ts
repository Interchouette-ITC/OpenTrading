// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * shell-5009 — Settings Alerts tab smoke.
 */

import {
  clickTopbarMenuItem,
  openTopbarBrandMenu,
  visitShellHome,
} from '../../support/shell';

const ALERTS_TAB = '#app-settings-tab-alerts';
const ALERTS_PANEL = '#app-settings-panel-alerts';

describe('shell / shell-5009 settings Alerts tab', () => {
  it('opens Alerts tab from Settings', () => {
    visitShellHome();
    openTopbarBrandMenu();
    clickTopbarMenuItem('Settings');
    cy.get(ALERTS_TAB).should('be.visible').click();
    cy.get(ALERTS_PANEL).should('be.visible');
    cy.get(ALERTS_PANEL).should('contain.text', 'Mute');
  });
});
