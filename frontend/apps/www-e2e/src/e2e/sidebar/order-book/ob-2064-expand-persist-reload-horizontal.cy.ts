// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2064 — OB expand flag default + reload (Cypress-only).
 */

import {
  ORDER_BOOK_EXPANDED_KEY,
  VIEWPORT_HORIZONTAL,
  assertExpandFlagStored,
  visitSidebar,
  waitAppUiReady,
} from '../../../support/sidebar';

const SHOT_ID = '2064-ob-1-expand-persist-reload-horizontal';

describe('sidebar / order-book / ob-2064 expand persist reload horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2064-expand-persist-reload-horizontal: default collapsed; expand and collapse survive reload', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();

    cy.get('.order-book-panel__toggle').should(
      'have.attr',
      'aria-expanded',
      'false',
    );
    cy.get('.order-book-panel--expanded').should('not.exist');
    cy.get(
      '[data-test-id-widget-type="orderbook"].widgetbar-widget-orderbook--collapsed',
    ).should('exist');
    cy.window().should((win) => {
      expect(win.localStorage.getItem(ORDER_BOOK_EXPANDED_KEY)).to.eq(null);
    });

    cy.get('.order-book-panel__toggle').click({ force: true });
    cy.get('.order-book-panel--expanded').should('exist');
    assertExpandFlagStored(ORDER_BOOK_EXPANDED_KEY, '1');

    cy.stubMarketsForSpec();
    cy.reload();
    cy.closeDisclaimer();
    waitAppUiReady();

    cy.get('.order-book-panel--expanded').should('exist');
    assertExpandFlagStored(ORDER_BOOK_EXPANDED_KEY, '1');

    cy.get('.order-book-panel__toggle').click({ force: true });
    cy.get('.order-book-panel--expanded').should('not.exist');
    assertExpandFlagStored(ORDER_BOOK_EXPANDED_KEY, '0');

    cy.stubMarketsForSpec();
    cy.reload();
    cy.closeDisclaimer();
    waitAppUiReady();

    cy.get('.order-book-panel--expanded').should('not.exist');
    cy.get(
      '[data-test-id-widget-type="orderbook"].widgetbar-widget-orderbook--collapsed',
    ).should('exist');
    assertExpandFlagStored(ORDER_BOOK_EXPANDED_KEY, '0');
  });
});
