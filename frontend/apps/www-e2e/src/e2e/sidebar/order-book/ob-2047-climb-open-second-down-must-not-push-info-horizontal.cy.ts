// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2047 — load → drag OB up → open OB → drag down → drag down again →
 * Info Y unchanged mid-gesture on both downs (no second-down invent push).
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

const SHOT_ID =
  '2047-ob-1-climb-open-second-down-must-not-push-info-horizontal';
/** Pixel-tight: OB drag must not nudge Info Y. */
const INFO_Y_TOL_PX = 1;
/** Drag collapsed OB up before open. */
const OB_CLIMB_UP_PX = -(12 * 16);
/** First drag-down after open (fold toward walls). */
const OB_DRAG_DOWN_1_PX = 12 * 16;
/** Second drag-down at walls — must not invent stack / push Info. */
const OB_DRAG_DOWN_2_PX = 12 * 16;

describe('sidebar / order-book / ob-2047 climb open second down must not push info horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2047-climb-open-second-down-must-not-push-info-horizontal: both downs keep Info Y', () => {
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
      const obTopBefore = before.obTop ?? 0;
      expect(infoTopBefore, 'Info Y before climb').to.be.greaterThan(0);

      dragObHeaderExpectInfoYStable(OB_CLIMB_UP_PX, infoTopBefore, {
        tolerancePx: INFO_Y_TOL_PX,
      }).then(({ obTops: climbTops }) => {
        assertOrderBookLayoutSettled();
        otSidebarDump().then((afterClimb) => {
          expect(
            afterClimb.infoTop ?? 0,
            'climb must not move Info top',
          ).to.be.closeTo(infoTopBefore, INFO_Y_TOL_PX);
          expect(
            afterClimb.obTop ?? 0,
            'climb raised OB toward list',
          ).to.be.at.most(obTopBefore - 24);
          expect(
            climbTops[climbTops.length - 1] ?? 0,
            'last mid-gesture climb OB top',
          ).to.be.at.most(obTopBefore - 24);

          clickObHeader();
          waitOrderBookExpandedWalls();
          assertOrderBookLayoutSettled();

          otSidebarDump().then((afterOpen) => {
            expect(afterOpen.orderBookExpanded, 'OB expanded').to.eq(true);
            expect(
              afterOpen.infoTop ?? 0,
              'open must not move Info top',
            ).to.be.closeTo(infoTopBefore, INFO_Y_TOL_PX);

            dragObHeaderExpectInfoYStable(OB_DRAG_DOWN_1_PX, infoTopBefore, {
              tolerancePx: INFO_Y_TOL_PX,
            }).then(() => {
              assertOrderBookLayoutSettled();
              otSidebarDump().then((afterDown1) => {
                expect(
                  afterDown1.infoTop ?? 0,
                  'first drag-down Info top',
                ).to.be.closeTo(infoTopBefore, INFO_Y_TOL_PX);
                expect(
                  afterDown1.infoBottom ?? 0,
                  'first drag-down Info bottom',
                ).to.be.closeTo(infoBottomBefore, INFO_Y_TOL_PX);

                dragObHeaderExpectInfoYStable(
                  OB_DRAG_DOWN_2_PX,
                  infoTopBefore,
                  { tolerancePx: INFO_Y_TOL_PX },
                ).then(() => {
                  assertOrderBookLayoutSettled();
                  otSidebarDump().then((afterDown2) => {
                    expect(
                      afterDown2.infoTop ?? 0,
                      'second drag-down Info top',
                    ).to.be.closeTo(infoTopBefore, INFO_Y_TOL_PX);
                    expect(
                      afterDown2.infoBottom ?? 0,
                      'second drag-down Info bottom',
                    ).to.be.closeTo(infoBottomBefore, INFO_Y_TOL_PX);
                  });
                });
              });
            });
          });
        });
      });
    });
  });
});
