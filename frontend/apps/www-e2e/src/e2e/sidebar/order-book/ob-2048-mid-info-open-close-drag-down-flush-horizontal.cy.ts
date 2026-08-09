// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2048 — load → Info mid → open OB → close OB → one-gesture OB down →
 * Info Y unchanged mid-gesture; OB stops flush with Info (no mid void flash).
 */

import {
  VIEWPORT_HORIZONTAL,
  assertOrderBookLayoutSettled,
  assertOrderBookTouchingInfo,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  dragObHeaderExpectInfoYStable,
  ensureOrderBookCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookExpandedWalls,
} from '../../../support/sidebar';

const SHOT_ID = '2048-ob-1-mid-info-open-close-drag-down-flush-horizontal';
/** Pixel-tight: OB drag must not nudge mid Info Y. */
const INFO_Y_TOL_PX = 1;
/** Mid park — Info chrome not at page bottom. */
const INFO_MID_DRAG_PX = 10 * 16;
/** One-gesture OB down after close (must stop at Info, not invent leftover). */
const OB_DRAG_DOWN_PX = 16 * 16;

describe('sidebar / order-book / ob-2048 mid info open close drag down flush horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2048-mid-info-open-close-drag-down-flush-horizontal: close then down keeps Info Y', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    dragInfoHeader(INFO_MID_DRAG_PX);
    assertOrderBookLayoutSettled();

    otSidebarDump().then((beforeOpen) => {
      const infoTopBefore = beforeOpen.infoTop ?? 0;
      const infoBottomBefore = beforeOpen.infoBottom ?? 0;
      expect(infoTopBefore, 'Info Y after mid park').to.be.greaterThan(0);
      expect(
        (beforeOpen.infoTop ?? 0) - (beforeOpen.obBottom ?? 0),
        'mid parked under Information',
      ).to.be.greaterThan(48);

      clickObHeader();
      waitOrderBookExpandedWalls();
      assertOrderBookLayoutSettled();

      otSidebarDump().then((afterOpen) => {
        expect(
          afterOpen.infoTop ?? 0,
          'open must not move mid Info top',
        ).to.be.closeTo(infoTopBefore, INFO_Y_TOL_PX);

        ensureOrderBookCollapsed();
        assertOrderBookLayoutSettled();

        otSidebarDump().then((afterClose) => {
          expect(afterClose.orderBookExpanded, 'OB collapsed').to.eq(false);
          expect(
            afterClose.infoTop ?? 0,
            'close must not move mid Info top',
          ).to.be.closeTo(infoTopBefore, INFO_Y_TOL_PX);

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
              assertOrderBookTouchingInfo(4);
            });
          });
        });
      });
    });
  });
});
