// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * info-1001 — load: expanded Information body health (horizontal).
 * 5 watchlist assets visible; OB visible; OB touching Info (no mid void);
 * 1D/1W/1M (+%) visible; 3M/6M/1Y % clipped.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertInfoExpandedHealth,
  assertInfoPerformanceBelowFoldHidden,
  assertOrderBookHeaderVisible,
  assertOrderBookTouchingInfo,
  assertWatchlistFiveAssetsVisible,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '1001-info-1-load-horizontal';

describe('sidebar / information / info-1001 load horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('Info', SHOT_ID);
  });

  it('info-1001-load-horizontal: 5 assets; OB touching Info; 1D/1W/1M visible; 3M/6M/1Y % clipped', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();
    assertOrderBookHeaderVisible();
    assertInfoExpandedHealth();
    assertOrderBookTouchingInfo();
    assertInfoPerformanceBelowFoldHidden();
    cy.screenshotUi('Info', SHOT_ID);
  });
});
