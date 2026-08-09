// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2045 — load → close Info → note Info Y → drag collapsed OB up →
 * drag OB down → Info Y unchanged mid-gesture and at end (no push, no
 * mouseup paint-back).
 */

import {
  VIEWPORT_HORIZONTAL,
  assertOrderBookLayoutSettled,
  assertWatchlistFiveAssetsVisible,
  dragObHeaderExpectInfoYStable,
  ensureInfoCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID =
  '2045-ob-1-collapsed-ob-drag-down-must-not-push-info-horizontal';
/** Pixel-tight: OB drag must not nudge collapsed Info Y. */
const INFO_Y_TOL_PX = 1;
/** Drag OB up toward the list (enough to climb; Info must stay put). */
const OB_DRAG_UP_PX = -(16 * 16);
/** Drag OB back down after climb (must not push Info, then snap both). */
const OB_DRAG_DOWN_PX = 20 * 16;

describe('sidebar / order-book / ob-2045 collapsed ob drag down must not push info horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2045-collapsed-ob-drag-down-must-not-push-info-horizontal: OB up/down keep Info Y', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    ensureInfoCollapsed();
    assertOrderBookLayoutSettled();

    otSidebarDump().then((before) => {
      const infoTopBefore = before.infoTop ?? 0;
      const infoBottomBefore = before.infoBottom ?? 0;
      const obTopBefore = before.obTop ?? 0;
      expect(infoTopBefore, 'Info Y before OB drag').to.be.greaterThan(0);
      expect(before.detailExpanded, 'Info collapsed').to.eq(false);
      expect(before.orderBookExpanded, 'OB collapsed').to.eq(false);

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
            afterUp.orderBookExpanded,
            'OB still collapsed after up',
          ).to.eq(false);
          expect(
            afterUp.infoBottom ?? 0,
            'OB drag-up end Info bottom',
          ).to.be.closeTo(infoBottomBefore, INFO_Y_TOL_PX);
          expect(
            afterUp.obTop ?? 0,
            'OB drag-up raised header toward list',
          ).to.be.at.most(obTopBefore - 24);
          expect(
            obTopsUp[obTopsUp.length - 1] ?? 0,
            'last mid-gesture OB top climbed',
          ).to.be.at.most(obTopBefore - 24);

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
                afterDown.infoTop ?? 0,
                'OB drag-down end Info top',
              ).to.be.closeTo(infoTopBefore, INFO_Y_TOL_PX);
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
