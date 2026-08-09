// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * list-3005 — under list compress, row height unchanged (no densify).
 */

import {
  VIEWPORT_HORIZONTAL,
  assertInfoDraggedToBottomMin,
  assertWatchlistFiveAssetsVisible,
  assertWatchlistTwoAssetsVisible,
  dragInfoHeader,
  dragObHeaderToListFloor,
  ensureOrderBookCollapsed,
  readVisibleWatchlistRowHeightPx,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '3005-list-1-no-densify-under-compress-horizontal';
const INFO_DRAG_DOWN_PX = 520;
const ROW_HEIGHT_TOL_PX = 2;

describe('sidebar / list / list-3005 no densify under compress horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('List', SHOT_ID);
  });

  it('list-3005-no-densify-under-compress-horizontal: row height stable', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    readVisibleWatchlistRowHeightPx().then((beforePx) => {
      expect(beforePx, 'baseline row height').to.be.greaterThan(8);

      dragInfoHeader(INFO_DRAG_DOWN_PX);
      assertInfoDraggedToBottomMin();
      ensureOrderBookCollapsed();
      dragObHeaderToListFloor();
      assertWatchlistTwoAssetsVisible();

      readVisibleWatchlistRowHeightPx().then((afterPx) => {
        expect(afterPx, 'compressed row height').to.be.closeTo(
          beforePx,
          ROW_HEIGHT_TOL_PX,
        );
      });
    });

    cy.screenshotUi('List', SHOT_ID);
  });
});
