// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * shell-5022 — topbar clock toggles UTC ↔ local.
 */

import { visitShellHome } from '../../support/shell';
import { DISPLAY_SETTINGS_KEY } from '../../support/theme';

describe('shell / shell-5022 topbar clock toggle', () => {
  it('toggles clockMode utc to local and back', () => {
    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.setItem(
          DISPLAY_SETTINGS_KEY,
          JSON.stringify({
            themeMode: 'light',
            lightStart: '08:00',
            darkStart: '20:00',
            clockMode: 'utc',
          }),
        );
      },
    });
    cy.closeDisclaimer();

    cy.get('button[aria-label="Show local time (currently UTC)"]')
      .should('be.visible')
      .click();
    cy.window().should((win) => {
      const parsed = JSON.parse(
        win.localStorage.getItem(DISPLAY_SETTINGS_KEY) as string,
      ) as { clockMode?: string };
      expect(parsed.clockMode).to.eq('local');
    });
    cy.get('button[aria-label^="Show UTC (currently"]').should('be.visible');

    cy.get('button[aria-label^="Show UTC (currently"]').click();
    cy.window().should((win) => {
      const parsed = JSON.parse(
        win.localStorage.getItem(DISPLAY_SETTINGS_KEY) as string,
      ) as { clockMode?: string };
      expect(parsed.clockMode).to.eq('utc');
    });
    cy.get('button[aria-label="Show local time (currently UTC)"]').should(
      'be.visible',
    );
  });
});
