// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2061 — seed tall OB → close (park mid) → add more mid → reopen (surplus
 * mid) → climb (compress + mid) → drag OB down through mid. Info Y must stay
 * put on every move sample and at mouseup. Must not raise `--list-content-rem`
 * mid-drag (that grows the list while mid floor holds and pushes Info).
 */

import {
  VIEWPORT_HORIZONTAL,
  assertOrderBookLayoutSettled,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  dragObHeader,
  dragObHeaderExpectInfoYStable,
  ensureInfoCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID = '2061-ob-1-mid-surplus-ob-down-info-y-stable-horizontal';
/** Large mid so first open can grow a tall stored height. */
const INFO_MID_SEED_PX = 24 * 16;
/** Extra mid after close so reopen leaves surplus under the book. */
const INFO_MID_EXTRA_PX = 8 * 16;
const INFO_Y_TOL_PX = 1;
/** Climb into list first (compress) then down through mid — user repro. */
const OB_UP_COMPRESS_PX = -(4 * 16);
/** Drag down through surplus mid (must not move Info). */
const OB_DOWN_THROUGH_MID_PX = 10 * 16;

describe('sidebar / order-book / ob-2061 mid surplus ob down info y stable horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2061-mid-surplus-ob-down-info-y-stable-horizontal: OB down through mid never moves Info Y', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    dragInfoHeader(INFO_MID_SEED_PX);
    assertOrderBookLayoutSettled();
    ensureInfoCollapsed();
    assertOrderBookLayoutSettled();

    clickObHeader();
    waitOrderBookReady();
    assertOrderBookLayoutSettled();

    clickObHeader();
    assertOrderBookLayoutSettled();

    dragInfoHeader(INFO_MID_EXTRA_PX);
    assertOrderBookLayoutSettled();

    clickObHeader();
    waitOrderBookReady();
    assertOrderBookLayoutSettled();

    // Climb first so compress + mid coexist (listContent must not jump on down).
    dragObHeader(OB_UP_COMPRESS_PX);
    assertOrderBookLayoutSettled();

    otSidebarDump().then((beforeDown) => {
      const infoY = beforeDown.infoTop ?? 0;
      const midPx = (beforeDown.infoTop ?? 0) - (beforeDown.obBottom ?? 0);
      const midRem = beforeDown.obLeftoverRem ?? 0;
      expect(beforeDown.orderBookExpanded, 'OB expanded').to.eq(true);
      expect(beforeDown.detailExpanded, 'Info collapsed').to.eq(false);
      expect(infoY, 'Info Y before mid-down').to.be.greaterThan(0);
      expect(
        midRem > 1 || midPx > 24,
        'surplus mid under OB before down (signal or painted)',
      ).to.eq(true);
      expect(
        beforeDown.listCompressRem ?? 0,
        'compress present after climb (user mid-down path)',
      ).to.be.greaterThan(0.5);

      dragObHeaderExpectInfoYStable(OB_DOWN_THROUGH_MID_PX, infoY, {
        tolerancePx: INFO_Y_TOL_PX,
        steps: 32,
      });
      assertOrderBookLayoutSettled();

      otSidebarDump().then((afterDown) => {
        expect(
          afterDown.infoTop ?? 0,
          'mouseup Info Y unchanged (no listContent jump / paint-back)',
        ).to.be.closeTo(infoY, INFO_Y_TOL_PX);
        expect(
          afterDown.infoLeftoverRem ?? 0,
          'info-leftover not shed by OB mid-down',
        ).to.be.closeTo(beforeDown.infoLeftoverRem ?? 0, 0.35);
        expect(
          (afterDown.obTop ?? 0) > (beforeDown.obTop ?? 0) + 16,
          'OB header moved down through mid',
        ).to.eq(true);
      });
    });
  });
});
