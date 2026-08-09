// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2062 — open OB flush → fold down toward walls → reverse up in the same
 * gesture. Info Y must stay put on every sample (absolute fold baselines must
 * reclaim list-leftover on reverse — no mid-gesture Info push).
 */

import {
  VIEWPORT_HORIZONTAL,
  assertOrderBookLayoutSettled,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragObHeaderPolylineExpectInfoYStable,
  ensureInfoCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookExpandedWalls,
} from '../../../support/sidebar';

const SHOT_ID = '2062-ob-1-fold-reverse-info-y-stable-horizontal';
const INFO_Y_TOL_PX = 1;
/** Fold well toward walls. */
const FOLD_DOWN_PX = 12 * 16;
/** Reverse most of the fold in the same gesture. */
const FOLD_REVERSE_PX = 4 * 16;

describe('sidebar / order-book / ob-2062 fold reverse info y stable horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2062-fold-reverse-info-y-stable-horizontal: fold down then reverse never moves Info Y', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    ensureInfoCollapsed();
    assertOrderBookLayoutSettled();
    clickObHeader();
    waitOrderBookExpandedWalls();
    assertOrderBookLayoutSettled();

    otSidebarDump().then((before) => {
      const infoY = before.infoTop ?? 0;
      expect(before.orderBookExpanded, 'OB expanded').to.eq(true);
      expect(
        (before.infoTop ?? 0) - (before.obBottom ?? 0),
        'flush with Info before fold',
      ).to.be.at.most(8);
      expect(infoY, 'Info Y before fold').to.be.greaterThan(0);

      dragObHeaderPolylineExpectInfoYStable(
        [
          { dy: FOLD_DOWN_PX, steps: 28 },
          { dy: FOLD_REVERSE_PX, steps: 24 },
        ],
        infoY,
        { tolerancePx: INFO_Y_TOL_PX },
      );
      assertOrderBookLayoutSettled();

      otSidebarDump().then((after) => {
        expect(
          after.infoTop ?? 0,
          'mouseup Info Y unchanged after fold reverse',
        ).to.be.closeTo(infoY, INFO_Y_TOL_PX);
        expect(
          after.infoLeftoverRem ?? 0,
          'info-leftover not shed by fold reverse',
        ).to.be.closeTo(before.infoLeftoverRem ?? 0, 0.35);
      });
    });
  });
});
