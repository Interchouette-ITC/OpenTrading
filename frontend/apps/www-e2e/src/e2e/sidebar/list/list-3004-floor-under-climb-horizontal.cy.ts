// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * list-3004 — OB climb to list floor (horizontal): height ≥6rem + ~2 rows.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertInfoDraggedToBottomMin,
  assertWatchlistFiveAssetsVisible,
  assertWatchlistFloorHeight,
  assertWatchlistTwoAssetsVisible,
  dragInfoHeader,
  dragObHeaderToListFloor,
  ensureOrderBookCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '3004-list-1-floor-under-climb-horizontal';
const INFO_DRAG_DOWN_PX = 520;

describe('sidebar / list / list-3004 floor under climb horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('List', SHOT_ID);
  });

  it('list-3004-floor-under-climb-horizontal: ≥6rem + 2 rows at floor', () => {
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

    assertWatchlistFloorHeight();
    assertWatchlistTwoAssetsVisible();
    otSidebarDump().should((d) => {
      expect(
        d.listCompressRem ?? 0,
        'listCompressRem at floor',
      ).to.be.greaterThan(1);
      expect(d.listLeftoverRem ?? 0, 'listLeftoverRem spent').to.be.lessThan(1);
    });

    cy.screenshotUi('List', SHOT_ID);
  });
});
