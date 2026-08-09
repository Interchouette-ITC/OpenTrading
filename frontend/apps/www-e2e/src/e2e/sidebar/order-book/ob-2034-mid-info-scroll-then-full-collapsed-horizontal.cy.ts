// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2034 — collapse Info → mid chrome → open OB into short room (body
 * overflows) → real body scroll must hold → Info to bottom → full book.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertInfoCollapsedAtPageBottom,
  assertOrderBookBodyOverflows,
  assertOrderBookExpandedHealth,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  ensureInfoCollapsed,
  resetOrderBookBodyScroll,
  scrollOrderBookBodyAndAssertHolds,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookExpandedWalls,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_SCROLL = '2034-ob-1-mid-info-scroll-collapsed-horizontal';
const SHOT_FULL = '2034-ob-2-info-bottom-full-collapsed-horizontal';
/** Mid park — short open OB that overflows; Info chrome not at page bottom. */
const INFO_MID_DRAG_PX = 10 * 16;
const INFO_TO_BOTTOM_PX = 50 * 16;

describe('sidebar / order-book / ob-2034 mid info scroll then full collapsed horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_FULL);
  });

  it('ob-2034-mid-info-scroll-then-full-collapsed-horizontal: scroll holds; Info bottom → full OB', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    ensureInfoCollapsed();
    dragInfoHeader(INFO_MID_DRAG_PX);
    clickObHeader();
    waitOrderBookExpandedWalls();
    assertOrderBookBodyOverflows();
    scrollOrderBookBodyAndAssertHolds('bottom');
    cy.screenshotUi('OB', SHOT_SCROLL);

    dragInfoHeader(INFO_TO_BOTTOM_PX);
    assertInfoCollapsedAtPageBottom();
    resetOrderBookBodyScroll();
    waitOrderBookReady();
    assertOrderBookExpandedHealth();
    assertWatchlistFiveAssetsVisible();
  });
});
