// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * shell-5012 — Open AI Chat from topbar / menu keeps main shell healthy.
 */

import {
  clickTopbarMenuItem,
  openTopbarBrandMenu,
  visitShellHome,
} from '../../support/shell';

describe('shell / shell-5012 open AI chat smoke', () => {
  it('topbar AI button invokes open without breaking main hosts', () => {
    visitShellHome();
    cy.window().then((win) => {
      cy.stub(win, 'open').as('windowOpen');
    });
    cy.get('button[aria-label="Open AI chat"]').should('be.visible').click();
    cy.get('@windowOpen').should('have.been.called');
    cy.get('app-root').should('exist');
    cy.get('app-center-sections').should('exist');
  });

  it('menu Open AI Chat invokes open without breaking main hosts', () => {
    visitShellHome();
    cy.window().then((win) => {
      cy.stub(win, 'open').as('windowOpenMenu');
    });
    openTopbarBrandMenu();
    clickTopbarMenuItem('Open AI Chat');
    cy.get('@windowOpenMenu').should('have.been.called');
    cy.get('app-price-chart').should('exist');
  });
});
