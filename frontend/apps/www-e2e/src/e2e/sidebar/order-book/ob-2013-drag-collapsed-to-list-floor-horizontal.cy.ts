// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2013 — collapsed OB drag up to list floor (horizontal).
 * Info to bottom → OB stays collapsed → drag OB up → only 2 assets visible.
 */

import {
  VIEWPORT_HORIZONTAL,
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

const SHOT_ID = '2013-ob-1-drag-collapsed-to-list-floor-horizontal';
const INFO_DRAG_DOWN_PX = 520;

describe('sidebar / order-book / ob-2013 drag collapsed to list floor horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2013-drag-collapsed-to-list-floor-horizontal: Info bottom; OB up; 2 assets', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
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
