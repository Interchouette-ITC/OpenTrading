// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2012 — collapsed OB drag to Info (vertical).
 * Info to bottom → OB stays collapsed → drag OB down → flush against Info.
 */

import {
  VIEWPORT_VERTICAL,
  assertInfoDraggedToBottomMin,
  assertOrderBookTouchingInfo,
  assertWatchlistFiveAssetsVisible,
  dragInfoHeader,
  dragObHeaderToTouchInfo,
  ensureOrderBookCollapsed,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '2012-ob-1-drag-collapsed-to-info-vertical';
const INFO_DRAG_DOWN_PX = 1600;

describe('sidebar / order-book / ob-2012 drag collapsed to info vertical', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2012-drag-collapsed-to-info-vertical: Info bottom; OB closed; drag OB touches Info', () => {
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
    dragObHeaderToTouchInfo();
    assertOrderBookTouchingInfo();

    cy.screenshotUi('OB', SHOT_ID);
  });
});
