// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2015 — expanded OB drag up to list floor (horizontal).
 * Info to bottom → open OB → drag OB up → full book visible; only 2 assets.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertInfoDraggedToBottomMin,
  assertOrderBookExpandedHealth,
  assertWatchlistFiveAssetsVisible,
  assertWatchlistTwoAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  dragObHeaderToListFloor,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID = '2015-ob-1-expand-drag-to-list-floor-horizontal';
const INFO_DRAG_DOWN_PX = 520;

describe('sidebar / order-book / ob-2015 expand drag to list floor horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2015-expand-drag-to-list-floor-horizontal: Info bottom; open OB; drag up; full OB; 2 assets', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    dragInfoHeader(INFO_DRAG_DOWN_PX);
    assertInfoDraggedToBottomMin();

    clickObHeader();
    waitOrderBookReady();
    dragObHeaderToListFloor();
    assertOrderBookExpandedHealth();
    assertWatchlistTwoAssetsVisible();

    cy.screenshotUi('OB', SHOT_ID);
  });
});
