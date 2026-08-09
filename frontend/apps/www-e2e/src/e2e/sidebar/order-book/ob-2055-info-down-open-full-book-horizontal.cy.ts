// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2055 — basic: load → Info down → open OB → full book (walls, Cumulative,
 * Group, Price/Size, Mid, ask + bid rows). Leftover must not cover bids.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertFullBookOpenVisible,
  assertOrderBookLayoutSettled,
  assertPaintedMidAtLeast,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID = '2055-ob-1-info-down-open-full-book-horizontal';
/** Dock Information toward the page bottom — opens mid under the book. */
const INFO_DOWN_PX = 520;

describe('sidebar / order-book / ob-2055 info down open full book horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2055-info-down-open-full-book-horizontal: Info down; open paints full book including bids', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    dragInfoHeader(INFO_DOWN_PX);
    assertOrderBookLayoutSettled();

    otSidebarDump().then((beforeOpen) => {
      assertPaintedMidAtLeast(
        beforeOpen,
        48,
        'mid under Information before open',
      );

      clickObHeader();
      waitOrderBookReady();
      assertOrderBookLayoutSettled();
      assertFullBookOpenVisible({ minObHeightPx: 300 });
      cy.get('.order-book-panel__row--bid').first().should('be.visible');
      cy.get('.order-book-panel__toolbar-btn')
        .should('be.visible')
        .and('contain.text', 'Cumulative');
    });
  });
});
