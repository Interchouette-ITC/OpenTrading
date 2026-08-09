// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2038 — load → note Information Y → open OB must grow without pushing
 * Information (grow-down into leftover, or grow-up into list room). Info Y
 * must stay put. After open the list slot is shorter (rows keep size):
 * 3 ≤ visible rows < 5.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertInfoPackedUnderOrderBook,
  assertOrderBookLayoutSettled,
  assertWatchlistFiveAssetsVisible,
  assertWatchlistVisibleRowCountInRange,
  clickObHeader,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookExpandedWalls,
} from '../../../support/sidebar';

const SHOT_ID = '2038-ob-1-open-must-not-push-info-horizontal';

describe('sidebar / order-book / ob-2038 open must not push info horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2038-open-must-not-push-info-horizontal: open keeps Info Y; no push', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    otSidebarDump().then((before) => {
      const infoTopBefore = before.infoTop ?? 0;
      const infoBottomBefore = before.infoBottom ?? 0;
      const infoHeightBefore = before.infoHeight ?? 0;
      const obTopBefore = before.obTop ?? 0;
      expect(infoTopBefore, 'Info Y before open').to.be.greaterThan(0);
      expect(before.detailExpanded, 'Info expanded at load').to.eq(true);

      clickObHeader();
      waitOrderBookExpandedWalls();
      assertOrderBookLayoutSettled();
      assertInfoPackedUnderOrderBook();
      // Walls-open shortens list; rows keep size → 3 or 4 in clip (not all 5).
      assertWatchlistVisibleRowCountInRange(3, 5);

      otSidebarDump().then((after) => {
        expect(
          after.infoTop ?? 0,
          'open must not push Information top',
        ).to.be.closeTo(infoTopBefore, 4);
        expect(
          after.infoBottom ?? 0,
          'open must not push Information bottom',
        ).to.be.closeTo(infoBottomBefore, 4);
        expect(
          after.infoHeight ?? 0,
          'open must not shrink Information height',
        ).to.be.closeTo(infoHeightBefore, 4);
        expect(
          after.obTop ?? 0,
          'open grows in place or up (header must not drop under list void)',
        ).to.be.at.most(obTopBefore + 4);
        expect(
          after.obLeftoverRem ?? 0,
          'open consumes mid leftover (no void under OB)',
        ).to.be.lessThan(1);
        expect(
          after.obHeight ?? 0,
          'open grew painted OB height into leftover',
        ).to.be.greaterThan((before.obHeight ?? 0) + 24);
      });
    });
  });
});
