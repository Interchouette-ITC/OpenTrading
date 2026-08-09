// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2044 — load → close Info → drag Info mid → note Info Y → open OB →
 * drag OB up → Info Y unchanged mid-gesture → drag OB down → Info Y unchanged
 * mid-gesture (not end-state-only).
 */

import {
  VIEWPORT_HORIZONTAL,
  assertOrderBookLayoutSettled,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  dragObHeaderExpectInfoYStable,
  ensureInfoCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookExpandedWalls,
} from '../../../support/sidebar';

const SHOT_ID = '2044-ob-1-mid-collapsed-open-ob-drag-info-y-stable-horizontal';
/** Pixel-tight: open / OB drag must not nudge collapsed mid Info Y. */
const INFO_Y_TOL_PX = 1;
/** Mid park — Info chrome not at page bottom. */
const INFO_MID_DRAG_PX = 10 * 16;
/** Drag OB up toward the list (enough to climb; Info must stay put). */
const OB_DRAG_UP_PX = -(12 * 16);
/** Drag OB back down after climb (Info must stay put). */
const OB_DRAG_DOWN_PX = 12 * 16;

describe('sidebar / order-book / ob-2044 mid collapsed open ob drag info y stable horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2044-mid-collapsed-open-ob-drag-info-y-stable-horizontal: OB up/down keep mid Info Y', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    ensureInfoCollapsed();
    dragInfoHeader(INFO_MID_DRAG_PX);
    assertOrderBookLayoutSettled();

    otSidebarDump().then((beforeOpen) => {
      const infoTopBefore = beforeOpen.infoTop ?? 0;
      const infoBottomBefore = beforeOpen.infoBottom ?? 0;
      expect(infoTopBefore, 'Info Y before open').to.be.greaterThan(0);
      expect(beforeOpen.detailExpanded, 'Info collapsed').to.eq(false);
      expect(
        (beforeOpen.infoTop ?? 0) - (beforeOpen.obBottom ?? 0),
        'mid parked under collapsed Information',
      ).to.be.greaterThan(48);

      clickObHeader();
      waitOrderBookExpandedWalls();
      assertOrderBookLayoutSettled();

      otSidebarDump().then((afterOpen) => {
        expect(
          afterOpen.detailExpanded,
          'Info still collapsed after open',
        ).to.eq(false);
        expect(
          afterOpen.infoTop ?? 0,
          'open must not move collapsed mid Info top',
        ).to.be.closeTo(infoTopBefore, INFO_Y_TOL_PX);
        expect(
          afterOpen.infoBottom ?? 0,
          'open must not move collapsed mid Info bottom',
        ).to.be.closeTo(infoBottomBefore, INFO_Y_TOL_PX);

        const obTopAfterOpen = afterOpen.obTop ?? 0;

        dragObHeaderExpectInfoYStable(OB_DRAG_UP_PX, infoTopBefore, {
          tolerancePx: INFO_Y_TOL_PX,
        }).then(({ obTops: obTopsUp }) => {
          assertOrderBookLayoutSettled();
          otSidebarDump().then((afterUp) => {
            expect(
              afterUp.detailExpanded,
              'Info still collapsed after OB drag-up',
            ).to.eq(false);
            expect(
              afterUp.infoBottom ?? 0,
              'OB drag-up end Info bottom',
            ).to.be.closeTo(infoBottomBefore, INFO_Y_TOL_PX);
            expect(
              afterUp.obTop ?? 0,
              'OB drag-up raised header toward list',
            ).to.be.at.most(obTopAfterOpen - 24);
            expect(
              obTopsUp[obTopsUp.length - 1] ?? 0,
              'last mid-gesture OB top climbed',
            ).to.be.at.most(obTopAfterOpen - 24);

            const obTopAfterUp = afterUp.obTop ?? 0;

            dragObHeaderExpectInfoYStable(OB_DRAG_DOWN_PX, infoTopBefore, {
              tolerancePx: INFO_Y_TOL_PX,
            }).then(({ obTops: obTopsDown }) => {
              assertOrderBookLayoutSettled();
              otSidebarDump().then((afterDown) => {
                expect(
                  afterDown.detailExpanded,
                  'Info still collapsed after OB drag-down',
                ).to.eq(false);
                expect(
                  afterDown.infoBottom ?? 0,
                  'OB drag-down end Info bottom',
                ).to.be.closeTo(infoBottomBefore, INFO_Y_TOL_PX);
                expect(
                  afterDown.obTop ?? 0,
                  'OB drag-down lowered header away from list',
                ).to.be.at.least(obTopAfterUp + 24);
                expect(
                  obTopsDown[obTopsDown.length - 1] ?? 0,
                  'last mid-gesture OB top lowered',
                ).to.be.at.least(obTopAfterUp + 24);
              });
            });
          });
        });
      });
    });
  });
});
