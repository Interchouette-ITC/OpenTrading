// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2017 — expanded OB drag to bottom → walls-only fold (horizontal).
 * Info to bottom → open OB → drag OB down → walls visible; Price/Size/depth folded.
 * Stays flush on Information after mouseup (no jump back under the list).
 */

import {
  VIEWPORT_HORIZONTAL,
  assertInfoDraggedToBottomMin,
  assertOrderBookTouchingInfo,
  assertOrderBookWallsOnlyFolded,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  dragObHeaderToWallsOnlyFold,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID = '2017-ob-1-expand-drag-bottom-walls-fold-horizontal';
const INFO_DRAG_DOWN_PX = 520;

describe('sidebar / order-book / ob-2017 expand drag bottom walls fold horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2017-expand-drag-bottom-walls-fold-horizontal: walls visible; book folded', () => {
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

    cy.screenshotUi('OB', SHOT_ID);
  });
});
