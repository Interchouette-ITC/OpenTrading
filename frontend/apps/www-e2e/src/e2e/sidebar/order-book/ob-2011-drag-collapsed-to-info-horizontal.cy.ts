// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2011 — collapsed OB drag to Info (horizontal).
 * Info to bottom → OB stays collapsed → drag OB down → flush against Info.
 */

import {
  VIEWPORT_HORIZONTAL,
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

const SHOT_ID = '2011-ob-1-drag-collapsed-to-info-horizontal';
const INFO_DRAG_DOWN_PX = 520;

describe('sidebar / order-book / ob-2011 drag collapsed to info horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2011-drag-collapsed-to-info-horizontal: Info bottom; OB closed; drag OB touches Info', () => {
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
    dragObHeaderToTouchInfo();
    assertOrderBookTouchingInfo();

    cy.screenshotUi('OB', SHOT_ID);
  });
});
