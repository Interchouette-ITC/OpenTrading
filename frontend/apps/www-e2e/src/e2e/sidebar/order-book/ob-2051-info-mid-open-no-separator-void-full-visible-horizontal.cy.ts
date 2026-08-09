// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2051 — load → Info down → OB down → open (walls+height) → close →
 * OB up max → Info mid → open → full OB visible (no leftover void / separator
 * under the book hiding body).
 */

import {
  VIEWPORT_HORIZONTAL,
  assertOrderBookBothWallsVisible,
  assertOrderBookExpandedHealth,
  assertOrderBookLayoutSettled,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  dragObHeader,
  dragObHeaderToListFloor,
  ensureOrderBookCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookExpandedWalls,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID =
  '2051-ob-1-info-mid-open-no-separator-void-full-visible-horizontal';
/** Dock Information toward the page bottom. */
const INFO_DOWN_PX = 520;
/** Park collapsed OB down (opens mid under the book). */
const OB_DOWN_PX = 12 * 16;
/** Info mid climb — not max / not flush. */
const INFO_MID_UP_PX = -(10 * 16);
/** Walls-only floor rem (must be above this after mid open with room). */
const WALLS_MIN_REM = 6.5;

describe('sidebar / order-book / ob-2051 info mid open no separator void full visible horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2051-info-mid-open-no-separator-void-full-visible-horizontal: mid open fills body; no void separator', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    dragInfoHeader(INFO_DOWN_PX);
    assertOrderBookLayoutSettled();

    dragObHeader(OB_DOWN_PX);
    assertOrderBookLayoutSettled();

    clickObHeader();
    waitOrderBookExpandedWalls();
    assertOrderBookLayoutSettled();

    otSidebarDump().then((afterFirstOpen) => {
      expect(afterFirstOpen.orderBookExpanded, 'OB expanded').to.eq(true);
      expect(
        afterFirstOpen.obHeight ?? 0,
        'first open painted height',
      ).to.be.greaterThan(90);
      assertOrderBookBothWallsVisible();

      ensureOrderBookCollapsed();
      assertOrderBookLayoutSettled();

      dragObHeaderToListFloor();
      assertOrderBookLayoutSettled();

      dragInfoHeader(INFO_MID_UP_PX);
      assertOrderBookLayoutSettled();

      otSidebarDump().then((beforeReopen) => {
        expect(
          (beforeReopen.infoTop ?? 0) - (beforeReopen.obBottom ?? 0),
          'mid parked under Information before reopen',
        ).to.be.greaterThan(48);

        clickObHeader();
        waitOrderBookReady();
        assertOrderBookLayoutSettled();
        assertOrderBookExpandedHealth();

        otSidebarDump().then((afterReopen) => {
          expect(
            afterReopen.orderBookExpanded,
            'OB expanded after mid open',
          ).to.eq(true);
          expect(
            afterReopen.obLayout?.orderbookHeightRem ?? 0,
            'mid open taller than walls-only (body not separator-clipped)',
          ).to.be.greaterThan(WALLS_MIN_REM + 1);
          expect(
            afterReopen.obHeight ?? 0,
            'full OB body painted',
          ).to.be.greaterThan(200);
          // Walls-only + leftover void is the separator-hide failure mode.
          if ((afterReopen.obLeftoverRem ?? 0) > 2) {
            expect(
              afterReopen.obLayout?.orderbookHeightRem ?? 0,
              'leftover void cannot sit under walls-only open',
            ).to.be.greaterThan(WALLS_MIN_REM + 1);
          }
        });
      });
    });
  });
});
