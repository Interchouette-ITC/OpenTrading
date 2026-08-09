// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2020 — walls-only fold then drag OB up → full book (vertical).
 * Info bottom → open OB → fold to walls → drag up max → complete OB visible.
 */

import {
  VIEWPORT_VERTICAL,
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

const SHOT_ID = '2020-ob-1-unfold-drag-up-full-vertical';
const INFO_DRAG_DOWN_PX = 1600;

describe('sidebar / order-book / ob-2020 unfold drag up full vertical', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2020-unfold-drag-up-full-vertical: fold walls; drag up; full OB', () => {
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
    dragObHeaderToWallsOnlyFold();
    assertOrderBookWallsOnlyFolded();
    assertOrderBookTouchingInfo();

    dragObHeaderToListFloor();
    assertOrderBookExpandedHealth();

    cy.screenshotUi('OB', SHOT_ID);
  });
});
