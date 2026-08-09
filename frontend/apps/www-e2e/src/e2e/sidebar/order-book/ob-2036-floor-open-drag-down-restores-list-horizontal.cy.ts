// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2036 — collapsed Info → bottom → collapsed OB to Info → OB to list floor
 * (2 assets) → open OB → drag OB to bottom must restore all 5 watchlist assets
 * (list-compress released; Info handle must not keep the list floor-parked).
 */

import {
  VIEWPORT_HORIZONTAL,
  assertInfoCollapsedAtPageBottom,
  assertOrderBookLayoutSettled,
  assertOrderBookTouchingInfo,
  assertWatchlistFiveAssetsVisible,
  assertWatchlistTwoAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  dragObHeaderToListFloor,
  dragObHeaderToTouchInfo,
  ensureInfoCollapsed,
  ensureOrderBookCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID = '2036-ob-1-floor-open-drag-down-restores-list-horizontal';
const INFO_DRAG_DOWN_PX = 800;

describe('sidebar / order-book / ob-2036 floor open drag down restores list horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2036-floor-open-drag-down-restores-list-horizontal: floor 2 assets; open; drag down; 5 assets', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    ensureInfoCollapsed();
    dragInfoHeader(INFO_DRAG_DOWN_PX);
    assertInfoCollapsedAtPageBottom();

    ensureOrderBookCollapsed();
    dragObHeaderToTouchInfo();
    assertOrderBookTouchingInfo();

    dragObHeaderToListFloor();
    assertWatchlistTwoAssetsVisible();
    otSidebarDump().then((atFloor) => {
      expect(
        atFloor.listCompressRem ?? 0,
        'list compress spent at floor before open',
      ).to.be.greaterThan(1);
    });

    clickObHeader();
    waitOrderBookReady();
    assertOrderBookLayoutSettled();
    assertWatchlistTwoAssetsVisible();

    dragObHeaderToTouchInfo();
    assertOrderBookLayoutSettled();
    assertOrderBookTouchingInfo();
    assertWatchlistFiveAssetsVisible();

    otSidebarDump().then((afterDown) => {
      expect(
        afterDown.listCompressRem ?? 0,
        'drag-down after open must release list-compress',
      ).to.be.lessThan(1);
      expect(
        afterDown.listLeftoverRem ?? 0,
        'released compress parks as list-leftover',
      ).to.be.greaterThan(1);
    });

    // Handle is a zero-height hit target (no painted strip between sections).
    cy.get('[data-test-id="widgetbar-info-handle"]')
      .should('exist')
      .and(($el) => {
        expect(
          ($el[0] as HTMLElement).getBoundingClientRect().height,
          'info handle paints no layout strip',
        ).to.eq(0);
      });
  });
});
