// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2066 — expanded book shows bid/ask price cells.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertOrderBookExpandedHealth,
  clickObHeader,
  dragInfoHeader,
  visitSidebar,
  waitAppUiReady,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID = '2066-ob-1-book-price-cells-horizontal';
const INFO_DRAG_DOWN_PX = 520;

describe('sidebar / order-book / ob-2066 book price cells horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2066-book-price-cells-horizontal: ask and bid prices visible', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    dragInfoHeader(INFO_DRAG_DOWN_PX);
    clickObHeader();
    waitOrderBookReady();
    assertOrderBookExpandedHealth();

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

    cy.screenshotUi('OB', SHOT_ID);
  });
});
