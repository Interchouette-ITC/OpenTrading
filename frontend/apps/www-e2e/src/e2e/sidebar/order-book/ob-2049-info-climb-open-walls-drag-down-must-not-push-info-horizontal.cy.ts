// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2049 — load → Info bottom → OB up → Info up (one gesture, near flush) →
 * note Info Y → open OB walls-only → drag OB down → Info Y unchanged
 * mid-gesture (OB stays put at walls; must not invent height into Info).
 */

import {
  VIEWPORT_HORIZONTAL,
  assertOrderBookLayoutSettled,
  assertOrderBookWallsOnlyFolded,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  dragObHeader,
  dragObHeaderExpectInfoYStable,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookExpandedWalls,
} from '../../../support/sidebar';

const SHOT_ID =
  '2049-ob-1-info-climb-open-walls-drag-down-must-not-push-info-horizontal';
/** Pixel-tight: OB drag must not nudge Info Y. */
const INFO_Y_TOL_PX = 1;
/** Dock Information chrome to the page bottom. */
const INFO_TO_BOTTOM_PX = 800;
/** Climb collapsed OB toward the list (opens mid under the book). */
const OB_DRAG_UP_PX = -(16 * 16);
/** Leave a few px of mid so open stays walls-capped (does not fill a tall book). */
const INFO_UP_LEAVE_MID_PX = 8;
/** OB drag-down at walls-only — header must stay; Info must stay. */
const OB_DRAG_DOWN_PX = 20 * 16;

describe('sidebar / order-book / ob-2049 info climb open walls drag down must not push info horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2049-info-climb-open-walls-drag-down-must-not-push-info-horizontal: walls open then down keeps Info Y', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    dragInfoHeader(INFO_TO_BOTTOM_PX);
    assertOrderBookLayoutSettled();

    dragObHeader(OB_DRAG_UP_PX);
    assertOrderBookLayoutSettled();

    otSidebarDump().then((afterObUp) => {
      const gapAfterObUp = (afterObUp.infoTop ?? 0) - (afterObUp.obBottom ?? 0);
      expect(
        gapAfterObUp,
        'mid under Information after OB climb',
      ).to.be.greaterThan(48);

      // One gesture: climb Info into mid (content-fit may leave a short painted
      // gap; leftover rem must be near-zero so open lands walls-only).
      dragInfoHeader(-(gapAfterObUp - INFO_UP_LEAVE_MID_PX));
      assertOrderBookLayoutSettled();

      otSidebarDump().then((beforeOpen) => {
        const infoTopBefore = beforeOpen.infoTop ?? 0;
        const infoBottomBefore = beforeOpen.infoBottom ?? 0;
        const obTopBefore = beforeOpen.obTop ?? 0;
        expect(infoTopBefore, 'Info Y after climb').to.be.greaterThan(0);
        expect(
          infoTopBefore,
          'Info climb raised chrome toward OB',
        ).to.be.lessThan((afterObUp.infoTop ?? 0) - 24);
        expect(
          beforeOpen.obLeftoverRem ?? 0,
          'Info climb consumed mid rem before open',
        ).to.be.lessThan(1);

        clickObHeader();
        waitOrderBookExpandedWalls();
        assertOrderBookLayoutSettled();
        assertOrderBookWallsOnlyFolded();

        otSidebarDump().then((afterOpen) => {
          expect(afterOpen.orderBookExpanded, 'OB expanded').to.eq(true);
          expect(
            afterOpen.infoTop ?? 0,
            'open must not move Info top',
          ).to.be.closeTo(infoTopBefore, INFO_Y_TOL_PX);
          expect(
            afterOpen.obTop ?? 0,
            'open must not nudge OB header Y',
          ).to.be.closeTo(obTopBefore, INFO_Y_TOL_PX);

          const infoTopNoted = afterOpen.infoTop ?? 0;
          const infoBottomNoted = afterOpen.infoBottom ?? 0;
          const obTopNoted = afterOpen.obTop ?? 0;
          expect(
            infoBottomNoted,
            'open must not move Info bottom',
          ).to.be.closeTo(infoBottomBefore, INFO_Y_TOL_PX);

          dragObHeaderExpectInfoYStable(OB_DRAG_DOWN_PX, infoTopNoted, {
            tolerancePx: INFO_Y_TOL_PX,
          }).then(({ obTops }) => {
            assertOrderBookLayoutSettled();
            assertOrderBookWallsOnlyFolded();

            otSidebarDump().then((afterDown) => {
              expect(
                afterDown.infoTop ?? 0,
                'OB drag-down end Info top',
              ).to.be.closeTo(infoTopNoted, INFO_Y_TOL_PX);
              expect(
                afterDown.infoBottom ?? 0,
                'OB drag-down end Info bottom',
              ).to.be.closeTo(infoBottomNoted, INFO_Y_TOL_PX);
              expect(
                afterDown.obTop ?? 0,
                'OB header stays put at walls (no invent down into Info)',
              ).to.be.closeTo(obTopNoted, INFO_Y_TOL_PX);
              expect(
                obTops[obTops.length - 1] ?? 0,
                'last mid-gesture OB top stays put',
              ).to.be.closeTo(obTopNoted, INFO_Y_TOL_PX);
            });
          });
        });
      });
    });
  });
});
