// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2052 — load → open OB → drag up → close → short OB down (~1rem + 14px mid,
 * not flush) → open → both Offer/Demand walls painted (height ≥ walls floor;
 * Demand must not clip under Info) → Info up → walls-only floor held.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertOrderBookBothWallsVisible,
  assertOrderBookLayoutSettled,
  assertOrderBookWallsOnlyFolded,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  dragObHeader,
  ensureOrderBookCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookExpandedWalls,
} from '../../../support/sidebar';

const SHOT_ID =
  '2052-ob-1-short-down-reopen-above-walls-info-up-keeps-min-horizontal';
/** Climb expanded OB toward the list before close. */
const OB_DRAG_UP_PX = -(16 * 16);
/**
 * Leave ~1rem + 14px mid under Information (not max / not flush). Short mid
 * used to open between collapsed and walls and clip Demand.
 */
const SHORT_MID_TARGET_PX = 16 + 14;
/** Info climb after reopen — must not crush OB below walls. */
const INFO_UP_PX = -(12 * 16);
/** Walls-only floor rem. */
const WALLS_MIN_REM = 6.5;

describe('sidebar / order-book / ob-2052 short down reopen above walls info up keeps min horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2052-short-down-reopen-above-walls-info-up-keeps-min-horizontal: reopen paints both walls; Info up keeps walls', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    clickObHeader();
    waitOrderBookExpandedWalls();
    assertOrderBookLayoutSettled();

    dragObHeader(OB_DRAG_UP_PX);
    assertOrderBookLayoutSettled();

    ensureOrderBookCollapsed();
    assertOrderBookLayoutSettled();

    otSidebarDump().then((collapsed) => {
      const mid = (collapsed.infoTop ?? 0) - (collapsed.obBottom ?? 0);
      const shortDownPx = Math.max(0, Math.round(mid - SHORT_MID_TARGET_PX));
      expect(shortDownPx, 'room to leave short mid').to.be.greaterThan(8);
      dragObHeader(shortDownPx);
      assertOrderBookLayoutSettled();

      otSidebarDump().then((afterShortDown) => {
        expect(afterShortDown.orderBookExpanded, 'OB collapsed').to.eq(false);
        const shortMid =
          (afterShortDown.infoTop ?? 0) - (afterShortDown.obBottom ?? 0);
        expect(
          shortMid,
          'short mid under Information (~1rem + 14px, not flush)',
        ).to.be.within(SHORT_MID_TARGET_PX - 8, SHORT_MID_TARGET_PX + 12);

        clickObHeader();
        waitOrderBookExpandedWalls();
        assertOrderBookLayoutSettled();
        assertOrderBookBothWallsVisible();

        otSidebarDump().then((afterReopen) => {
          expect(afterReopen.orderBookExpanded, 'OB expanded').to.eq(true);
          const reopenRem = afterReopen.obLayout?.orderbookHeightRem ?? 0;
          expect(
            reopenRem,
            'reopen height at least walls-only floor (watch height)',
          ).to.be.at.least(WALLS_MIN_REM - 0.05);
          expect(
            afterReopen.obHeight ?? 0,
            'reopen painted height covers both walls',
          ).to.be.greaterThan(90);

          dragInfoHeader(INFO_UP_PX);
          assertOrderBookLayoutSettled();
          waitOrderBookExpandedWalls();
          assertOrderBookWallsOnlyFolded();

          otSidebarDump().then((afterInfoUp) => {
            expect(
              afterInfoUp.orderBookExpanded,
              'OB still expanded after Info up',
            ).to.eq(true);
            expect(
              afterInfoUp.obLayout?.orderbookHeightRem ?? 0,
              'Info up respects walls-only minimum',
            ).to.be.at.least(WALLS_MIN_REM - 0.05);
            expect(
              afterInfoUp.obHeight ?? 0,
              'walls floor still painted after Info up',
            ).to.be.greaterThan(90);
          });
        });
      });
    });
  });
});
