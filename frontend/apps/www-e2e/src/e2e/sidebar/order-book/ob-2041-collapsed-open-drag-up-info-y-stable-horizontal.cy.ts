// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2041 — load → close Info → note Info Y → open OB → Info Y unchanged →
 * drag OB up → Info Y unchanged mid-gesture and at end.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertOrderBookLayoutSettled,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragObHeaderExpectInfoYStable,
  ensureInfoCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookExpandedWalls,
} from '../../../support/sidebar';

const SHOT_ID = '2041-ob-1-collapsed-open-drag-up-info-y-stable-horizontal';
/** Pixel-tight: open / OB drag must not nudge collapsed Info Y. */
const INFO_Y_TOL_PX = 1;
/** Drag OB up toward the list (enough to climb; Info must stay put). */
const OB_DRAG_UP_PX = -(12 * 16);

describe('sidebar / order-book / ob-2041 collapsed open drag up info y stable horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2041-collapsed-open-drag-up-info-y-stable-horizontal: open + OB up keep Info Y', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    ensureInfoCollapsed();
    assertOrderBookLayoutSettled();

    otSidebarDump().then((beforeOpen) => {
      const infoTopBefore = beforeOpen.infoTop ?? 0;
      const infoBottomBefore = beforeOpen.infoBottom ?? 0;
      expect(infoTopBefore, 'Info Y before open').to.be.greaterThan(0);
      expect(beforeOpen.detailExpanded, 'Info collapsed').to.eq(false);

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
          'open must not move collapsed Info top',
        ).to.be.closeTo(infoTopBefore, INFO_Y_TOL_PX);
        expect(
          afterOpen.infoBottom ?? 0,
          'open must not move collapsed Info bottom',
        ).to.be.closeTo(infoBottomBefore, INFO_Y_TOL_PX);

        const infoTopAfterOpen = afterOpen.infoTop ?? 0;
        const infoBottomAfterOpen = afterOpen.infoBottom ?? 0;
        const obTopAfterOpen = afterOpen.obTop ?? 0;

        dragObHeaderExpectInfoYStable(OB_DRAG_UP_PX, infoTopAfterOpen, {
          tolerancePx: INFO_Y_TOL_PX,
        }).then(({ obTops }) => {
          assertOrderBookLayoutSettled();
          otSidebarDump().then((afterDrag) => {
            expect(
              afterDrag.detailExpanded,
              'Info still collapsed after OB drag',
            ).to.eq(false);
            expect(
              afterDrag.infoTop ?? 0,
              'OB drag-up end Info top',
            ).to.be.closeTo(infoTopAfterOpen, INFO_Y_TOL_PX);
            expect(
              afterDrag.infoBottom ?? 0,
              'OB drag-up end Info bottom',
            ).to.be.closeTo(infoBottomAfterOpen, INFO_Y_TOL_PX);
            expect(
              afterDrag.obTop ?? 0,
              'OB drag-up raised header toward list',
            ).to.be.at.most(obTopAfterOpen - 24);
            expect(
              obTops[obTops.length - 1] ?? 0,
              'last mid-gesture OB top climbed',
            ).to.be.at.most(obTopAfterOpen - 24);
          });
        });
      });
    });
  });
});
