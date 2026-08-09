// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Home shell basics: title, symbol, default interval, chart hosts.
 */

describe('shell / shell-5002 home shell', () => {
  beforeEach(() => {
    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.removeItem('chart-interval');
      },
    });
    cy.closeDisclaimer();
  });

  it('shows OpenTrading shell after disclaimer is closed', () => {
    cy.title().should('eq', 'OpenTrading');
    cy.get('app-root').should('exist');
    cy.get('#legal-disclaimer-title').should('not.exist');
    cy.contains('BTCUSDT').should('be.visible');
    cy.get('[role="radiogroup"][aria-label="Chart interval"]').should(
      'be.visible',
    );
    cy.get('app-center-sections').should('exist');
    cy.get('app-price-chart').should('be.visible');
  });

  it('exposes day interval as the default selection', () => {
    cy.get('[role="radio"][aria-label="1 day"]').should(
      'have.attr',
      'aria-checked',
      'true',
    );
    cy.get('[role="radiogroup"][aria-label="Chart interval"]').should(
      'be.visible',
    );
  });
});
