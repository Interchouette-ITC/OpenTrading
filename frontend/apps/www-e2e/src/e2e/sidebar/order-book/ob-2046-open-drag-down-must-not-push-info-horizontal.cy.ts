// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2046 — load → note Info Y → open OB → drag OB down → Info Y unchanged
 * mid-gesture and at end (no push, no mouseup paint-back).
 */

import {
  VIEWPORT_HORIZONTAL,
  assertOrderBookLayoutSettled,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragObHeaderExpectInfoYStable,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookExpandedWalls,
} from '../../../support/sidebar';

const SHOT_ID = '2046-ob-1-open-drag-down-must-not-push-info-horizontal';
/** Pixel-tight: OB drag must not nudge Info Y. */
const INFO_Y_TOL_PX = 1;
/** Drag OB down after open (must not push Info). */
const OB_DRAG_DOWN_PX = 12 * 16;

describe('sidebar / order-book / ob-2046 open drag down must not push info horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2046-open-drag-down-must-not-push-info-horizontal: open then OB down keeps Info Y', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();
    assertOrderBookLayoutSettled();

    otSidebarDump().then((before) => {
      const infoTopBefore = before.infoTop ?? 0;
      const infoBottomBefore = before.infoBottom ?? 0;
      expect(infoTopBefore, 'Info Y before open').to.be.greaterThan(0);
      expect(before.orderBookExpanded, 'OB collapsed on load').to.eq(false);

      clickObHeader();
      waitOrderBookExpandedWalls();
      assertOrderBookLayoutSettled();

      otSidebarDump().then((afterOpen) => {
        expect(afterOpen.orderBookExpanded, 'OB expanded').to.eq(true);
        expect(
          afterOpen.infoTop ?? 0,
          'open must not move Info top',
        ).to.be.closeTo(infoTopBefore, INFO_Y_TOL_PX);
        expect(
          afterOpen.infoBottom ?? 0,
          'open must not move Info bottom',
        ).to.be.closeTo(infoBottomBefore, INFO_Y_TOL_PX);

        dragObHeaderExpectInfoYStable(OB_DRAG_DOWN_PX, infoTopBefore, {
          tolerancePx: INFO_Y_TOL_PX,
        }).then(() => {
          assertOrderBookLayoutSettled();
          otSidebarDump().then((afterDown) => {
            expect(
              afterDown.infoTop ?? 0,
              'OB drag-down end Info top',
            ).to.be.closeTo(infoTopBefore, INFO_Y_TOL_PX);
            expect(
              afterDown.infoBottom ?? 0,
              'OB drag-down end Info bottom',
            ).to.be.closeTo(infoBottomBefore, INFO_Y_TOL_PX);
          });
        });
      });
    });
  });
});
