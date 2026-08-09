// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * shell-5027 — Legal / About modal content smoke (body host, not open-only).
 */

import {
  clickTopbarMenuItem,
  openTopbarBrandMenu,
  visitShellHome,
} from '../../support/shell';

describe('shell / shell-5027 legal about content', () => {
  it('About modal shows title and body content', () => {
    visitShellHome();
    openTopbarBrandMenu();
    clickTopbarMenuItem('About OpenTrading');
    cy.contains('.modal-title, [role="dialog"]', /About/i).should('exist');
    cy.get('.modal.modal--visible .modal-body, [role="dialog"]')
      .should('exist')
      .and(($el) => {
        expect($el.text().trim().length, 'about body').to.be.greaterThan(20);
      });
    cy.get('.modal.modal--visible .btn-close, button[aria-label="Close"]')
      .first()
      .click({ force: true });

    openTopbarBrandMenu();
    clickTopbarMenuItem('Risk disclaimer and privacy');
    cy.get('#legal-disclaimer-title').should('be.visible');
    cy.get('.legal-disclaimer__text').should('have.length', 2);
    cy.get('.legal-disclaimer__text')
      .first()
      .should('be.visible')
      .and('contain.text', 'Not financial advice');
    cy.get('.legal-disclaimer__text')
      .last()
      .should('be.visible')
      .and('contain.text', 'Privacy Notice');
    cy.contains('app-legal-disclaimer button', 'Close').click();
    cy.get('#legal-disclaimer-title').should('not.exist');
  });
});
