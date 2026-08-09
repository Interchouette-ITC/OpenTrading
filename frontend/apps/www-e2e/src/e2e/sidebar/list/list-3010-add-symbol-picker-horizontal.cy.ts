// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * list-3010 — add symbol via market picker popular pill; restore by remove.
 */

import {
  SEL,
  VIEWPORT_HORIZONTAL,
  assertWatchlistFiveAssetsVisible,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '3010-list-1-add-symbol-picker-horizontal';

describe('sidebar / list / list-3010 add symbol picker horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('List', SHOT_ID);
  });

  it('list-3010-add-symbol-picker-horizontal: SOLUSDT appears then removed', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    cy.get('[data-name="add-symbol-button"]').should('be.visible').click();
    cy.get('.modal.modal--visible').should('exist');
    cy.contains('.modal-title', 'Add Symbol').should('exist');
    cy.get('button[aria-label="Add SOL to watchlist"]', { timeout: 20_000 })
      .should('exist')
      .click({ force: true });
    cy.get('.modal.modal--visible .btn-close').click({ force: true });
    cy.get('.modal.modal--visible').should('not.exist');

    cy.get(SEL.watchlistRow).should('have.length', 6);
    cy.get(SEL.watchlistRow)
      .filter(':contains("SOLUSDT")')
      .should('have.length.at.least', 1);

    cy.contains(SEL.watchlistRow, 'SOLUSDT')
      .find('button[aria-label="Remove SOLUSDT from watchlist"]')
      .click({ force: true });
    cy.get(SEL.watchlistRow).should('have.length', 5);
    assertWatchlistFiveAssetsVisible();

    cy.screenshotUi('List', SHOT_ID);
  });
});
