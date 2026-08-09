// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2056 — basic: load → close Info → drag Info mid → open OB → full book
 * (walls, Cumulative, Group, Price/Size, Mid, ask + bid rows). Not walls-only.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertFullBookOpenVisible,
  assertOrderBookLayoutSettled,
  assertPaintedMidAtLeast,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  ensureInfoCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID = '2056-ob-1-collapsed-info-mid-open-full-book-horizontal';
/**
 * Collapsed Info mid park — enough mid for full book (asks + Mid + bids),
 * not flush / not page-bottom max.
 */
const INFO_MID_DOWN_PX = 22 * 16;

describe('sidebar / order-book / ob-2056 collapsed info mid open full book horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2056-collapsed-info-mid-open-full-book-horizontal: collapsed mid; open paints full book including bids', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    ensureInfoCollapsed();
    assertOrderBookLayoutSettled();

    dragInfoHeader(INFO_MID_DOWN_PX);
    assertOrderBookLayoutSettled();

    otSidebarDump().then((beforeOpen) => {
      expect(beforeOpen.detailExpanded, 'Info collapsed').to.eq(false);
      assertPaintedMidAtLeast(
        beforeOpen,
        200,
        'mid under collapsed Information before open',
      );

      clickObHeader();
      waitOrderBookReady();
      assertOrderBookLayoutSettled();
      assertFullBookOpenVisible({
        minObHeightPx: 300,
        minHeightRem: 10,
        detailExpanded: false,
      });
      cy.get('.order-book-panel__row--bid').first().should('be.visible');
      cy.get('.order-book-panel__toolbar-btn')
        .should('be.visible')
        .and('contain.text', 'Cumulative');
    });
  });
});
