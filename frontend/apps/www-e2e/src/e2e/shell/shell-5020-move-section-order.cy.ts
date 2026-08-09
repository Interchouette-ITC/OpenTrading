// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * shell-5020 — move section up/down changes DOM order.
 */

import { visitShellHome } from '../../support/shell';

describe('shell / shell-5020 move section order', () => {
  it('moves RSI pane up so it precedes MACD in DOM', () => {
    visitShellHome();
    cy.get('.center-sections__pane')
      .eq(2)
      .within(() => {
        cy.get('select[aria-label="Chart type for section 2"]').should(
          'have.value',
          'macd',
        );
      });
    cy.get('.center-sections__pane')
      .eq(3)
      .within(() => {
        cy.get('select[aria-label="Chart type for section 3"]').should(
          'have.value',
          'rsi',
        );
        cy.get('button[aria-label="Move section up"]')
          .should('be.enabled')
          .click({ force: true });
      });
    // After move-up, former section 3 sits above former section 2 in DOM.
    cy.get('.center-sections__pane')
      .eq(2)
      .find('select.center-sections__chart-select')
      .should('have.value', 'rsi');
    cy.get('.center-sections__pane')
      .eq(3)
      .find('select.center-sections__chart-select')
      .should('have.value', 'macd');
  });
});
