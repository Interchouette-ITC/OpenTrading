// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2019 — walls-only fold then drag OB up → full book (horizontal).
 * Info bottom → open OB → fold to walls → drag up max → complete OB visible.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertInfoDraggedToBottomMin,
  assertOrderBookExpandedHealth,
  assertOrderBookTouchingInfo,
  assertOrderBookWallsOnlyFolded,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  dragObHeaderToListFloor,
  dragObHeaderToWallsOnlyFold,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID = '2019-ob-1-unfold-drag-up-full-horizontal';
const INFO_DRAG_DOWN_PX = 520;

describe('sidebar / order-book / ob-2019 unfold drag up full horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2019-unfold-drag-up-full-horizontal: fold walls; drag up; full OB', () => {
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
    dragObHeaderToWallsOnlyFold();
    assertOrderBookWallsOnlyFolded();
    assertOrderBookTouchingInfo();

    dragObHeaderToListFloor();
    assertOrderBookExpandedHealth();

    cy.screenshotUi('OB', SHOT_ID);
  });
});
