// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * list-3007 — intentional list-leftover after OB parks toward Info.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertInfoDraggedToBottomMin,
  assertListLeftoverParked,
  assertOrderBookTouchingInfo,
  assertWatchlistFiveAssetsVisible,
  dragInfoHeader,
  dragObHeaderToTouchInfo,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '3007-list-1-intentional-leftover-horizontal';
const INFO_DRAG_DOWN_PX = 520;

describe('sidebar / list / list-3007 intentional leftover horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('List', SHOT_ID);
  });

  it('list-3007-intentional-leftover-horizontal: leftover parks chart-bg', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    dragInfoHeader(INFO_DRAG_DOWN_PX);
    assertInfoDraggedToBottomMin();

    dragObHeaderToTouchInfo();
    assertOrderBookTouchingInfo();
    assertListLeftoverParked(4);
    assertWatchlistFiveAssetsVisible();

    cy.screenshotUi('List', SHOT_ID);
  });
});
