// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2014 — collapsed OB drag up to list floor (vertical).
 * Info to bottom → OB stays collapsed → drag OB up → only 2 assets visible.
 */

import {
  VIEWPORT_VERTICAL,
  assertInfoDraggedToBottomMin,
  assertWatchlistFiveAssetsVisible,
  assertWatchlistTwoAssetsVisible,
  dragInfoHeader,
  dragObHeaderToListFloor,
  ensureOrderBookCollapsed,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '2014-ob-1-drag-collapsed-to-list-floor-vertical';
const INFO_DRAG_DOWN_PX = 1600;

describe('sidebar / order-book / ob-2014 drag collapsed to list floor vertical', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2014-drag-collapsed-to-list-floor-vertical: Info bottom; OB up; 2 assets', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_VERTICAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    dragInfoHeader(INFO_DRAG_DOWN_PX);
    assertInfoDraggedToBottomMin();

    ensureOrderBookCollapsed();
    dragObHeaderToListFloor();
    assertWatchlistTwoAssetsVisible();

    cy.screenshotUi('OB', SHOT_ID);
  });
});
