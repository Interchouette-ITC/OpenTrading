// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2016 — expanded OB drag up to list floor (vertical).
 * Info to bottom → open OB → drag OB up → full book visible; only 2 assets.
 */

import {
  VIEWPORT_VERTICAL,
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

const SHOT_ID = '2016-ob-1-expand-drag-to-list-floor-vertical';
const INFO_DRAG_DOWN_PX = 1600;

describe('sidebar / order-book / ob-2016 expand drag to list floor vertical', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2016-expand-drag-to-list-floor-vertical: Info bottom; open OB; drag up; full OB; 2 assets', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_VERTICAL,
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
