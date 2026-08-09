// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** Docker all-in-one uses prod (`hostedDemo`); host hybrid (:4200) does not show the gate. */
const isDockerWwwStack = (): boolean =>
  (Cypress.config('baseUrl') ?? '').includes(':8080');

describe('shell / shell-5003 closeDisclaimer command', () => {
  it('closes the legal disclaimer gate when the hosted gate is enabled', () => {
    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.removeItem('ot_legal_acceptance');
      },
    });

    if (isDockerWwwStack()) {
      cy.get('#legal-disclaimer-title').should('be.visible');
      cy.closeDisclaimer();
      cy.get('#legal-disclaimer-title').should('not.exist');
    } else {
      cy.get('#legal-disclaimer-title').should('not.exist');
      cy.closeDisclaimer();
      cy.get('#legal-disclaimer-title').should('not.exist');
    }

    cy.contains('BTCUSDT').should('be.visible');
  });
});
