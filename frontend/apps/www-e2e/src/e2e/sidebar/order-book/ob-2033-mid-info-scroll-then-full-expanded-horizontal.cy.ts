// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2033 — expanded Info parked mid (not bottom) → open OB into short room
 * (body overflows) → real body scroll must hold → Info to bottom → full book.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertInfoDraggedToBottomMin,
  assertOrderBookBodyOverflows,
  assertOrderBookExpandedHealth,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  resetOrderBookBodyScroll,
  scrollOrderBookBodyAndAssertHolds,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookExpandedWalls,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_SCROLL = '2033-ob-1-mid-info-scroll-expanded-horizontal';
const SHOT_FULL = '2033-ob-2-info-bottom-full-expanded-horizontal';
/** Mid park — short open OB that overflows; Info still mid-page for the scroll shot. */
const INFO_MID_DRAG_PX = 10 * 16;
const INFO_TO_BOTTOM_PX = 50 * 16;

describe('sidebar / order-book / ob-2033 mid info scroll then full expanded horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_FULL);
  });

  it('ob-2033-mid-info-scroll-then-full-expanded-horizontal: scroll holds; Info bottom → full OB', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    dragInfoHeader(INFO_MID_DRAG_PX);
    clickObHeader();
    waitOrderBookExpandedWalls();
    assertOrderBookBodyOverflows();
    scrollOrderBookBodyAndAssertHolds('bottom');
    cy.screenshotUi('OB', SHOT_SCROLL);

    dragInfoHeader(INFO_TO_BOTTOM_PX);
    assertInfoDraggedToBottomMin();
    resetOrderBookBodyScroll();
    waitOrderBookReady();
    assertOrderBookExpandedHealth();
    assertWatchlistFiveAssetsVisible();
  });
});
