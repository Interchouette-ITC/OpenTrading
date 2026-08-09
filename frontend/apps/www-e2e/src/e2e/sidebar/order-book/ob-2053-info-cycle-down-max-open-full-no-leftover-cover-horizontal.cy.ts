// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2053 — load → close Info → Info mid (not flush) → open/close OB → open
 * Info → Info up max (one gesture) → Info down max (one gesture) → open OB →
 * full book visible (Mid + walls); ob-leftover must not clip / cover the body.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertFullBookOpenVisible,
  assertOrderBookLayoutSettled,
  assertPaintedMidAtLeast,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  ensureInfoCollapsed,
  ensureInfoExpanded,
  ensureOrderBookCollapsed,
  otSidebarDump,
  paintedMidPx,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookExpandedWalls,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID =
  '2053-ob-1-info-cycle-down-max-open-full-no-leftover-cover-horizontal';
/** Collapsed Info park — mid, not page-bottom flush. */
const INFO_COLLAPSED_MID_DOWN_PX = 8 * 16;
/** Extra climb past painted mid so one gesture reaches content-fit max. */
const INFO_UP_MAX_EXTRA_PX = 250;
/** One-gesture Info down to page bottom (oversized travel). */
const INFO_DOWN_MAX_PX = 800;

describe('sidebar / order-book / ob-2053 info cycle down max open full no leftover cover horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2053-info-cycle-down-max-open-full-no-leftover-cover-horizontal: after Info up/down max, open shows Mid; leftover does not cover', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    ensureInfoCollapsed();
    assertOrderBookLayoutSettled();

    dragInfoHeader(INFO_COLLAPSED_MID_DOWN_PX);
    assertOrderBookLayoutSettled();

    clickObHeader();
    waitOrderBookExpandedWalls();
    assertOrderBookLayoutSettled();
    ensureOrderBookCollapsed();
    assertOrderBookLayoutSettled();

    ensureInfoExpanded();
    assertOrderBookLayoutSettled();

    otSidebarDump().then((beforeUp) => {
      assertPaintedMidAtLeast(beforeUp, 48, 'room for Info climb');

      dragInfoHeader(-(paintedMidPx(beforeUp) + INFO_UP_MAX_EXTRA_PX));
      assertOrderBookLayoutSettled();

      otSidebarDump().then((afterUp) => {
        expect(
          afterUp.infoTop ?? 0,
          'Info climbed toward OB (max one gesture)',
        ).to.be.lessThan((beforeUp.infoTop ?? 0) - 24);

        dragInfoHeader(INFO_DOWN_MAX_PX);
        assertOrderBookLayoutSettled();

        otSidebarDump().then((afterDown) => {
          expect(
            afterDown.infoTop ?? 0,
            'Info down max lowered chrome',
          ).to.be.greaterThan((afterUp.infoTop ?? 0) + 24);
          assertPaintedMidAtLeast(
            afterDown,
            48,
            'mid under Information before final open',
          );

          clickObHeader();
          waitOrderBookReady();
          assertOrderBookLayoutSettled();
          assertFullBookOpenVisible({ minObHeightPx: 200 });
        });
      });
    });
  });
});
