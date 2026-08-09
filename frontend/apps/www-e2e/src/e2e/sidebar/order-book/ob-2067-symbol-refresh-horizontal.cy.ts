// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2067 — symbol change refreshes order book (not stuck on prior).
 */

import {
  VIEWPORT_HORIZONTAL,
  clickObHeader,
  dragInfoHeader,
  visitSidebar,
  waitAppUiReady,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID = '2067-ob-1-symbol-refresh-horizontal';
const INFO_DRAG_DOWN_PX = 520;

describe('sidebar / order-book / ob-2067 symbol refresh horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2067-symbol-refresh-horizontal: ETH select keeps book healthy', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    dragInfoHeader(INFO_DRAG_DOWN_PX);
    clickObHeader();
    waitOrderBookReady();

    cy.contains('.watchlist-row', 'ETHUSDT').should('exist').click({
      force: true,
    });
    cy.get('.topbar-brand__symbol', { timeout: 15_000 }).should(
      'contain.text',
      'ETHUSDT',
    );
    waitOrderBookReady();

    cy.get('.order-book-panel__row--ask .order-book-panel__cell--price')
      .first()
      .should('be.visible')
      .invoke('text')
      .should('match', /\d/);
    cy.get('.order-book-panel__row--bid .order-book-panel__cell--price')
      .first()
      .should('be.visible')
      .invoke('text')
      .should('match', /\d/);
    cy.get('.order-book-panel__spread-mid').should('be.visible');

    cy.screenshotUi('OB', SHOT_ID);
  });
});
