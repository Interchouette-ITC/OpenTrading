// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * list-3009 — OB climb to list floor (vertical): height ≥6rem + ~2 rows.
 */

import {
  VIEWPORT_VERTICAL,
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

const SHOT_ID = '3009-list-1-floor-under-climb-vertical';
const INFO_DRAG_DOWN_PX = 900;

describe('sidebar / list / list-3009 floor under climb vertical', () => {
  afterEach(() => {
    cy.screenshotUi('List', SHOT_ID);
  });

  it('list-3009-floor-under-climb-vertical: ≥6rem + 2 rows at floor', () => {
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

    assertWatchlistFloorHeight();
    assertWatchlistTwoAssetsVisible();
    otSidebarDump().should((d) => {
      expect(
        d.listCompressRem ?? 0,
        'listCompressRem at floor',
      ).to.be.greaterThan(1);
    });

    cy.screenshotUi('List', SHOT_ID);
  });
});
