// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2039 — Info parked mid (not page bottom) → open OB → drag OB up →
 * full complete book (no incomplete walls-only / chart-bg void under OB).
 */

import {
  VIEWPORT_HORIZONTAL,
  assertInfoPackedUnderOrderBook,
  assertObDragUpOneGestureReachesListFloor,
  assertOrderBookExpandedHealth,
  assertOrderBookLayoutSettled,
  assertWatchlistFiveAssetsVisible,
  assertWatchlistTwoAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookExpandedWalls,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID = '2039-ob-1-mid-info-open-drag-up-full-horizontal';
/** Mid park — not page bottom; short open room then climb to floor. */
const INFO_MID_DRAG_PX = 10 * 16;

describe('sidebar / order-book / ob-2039 mid info open drag up full horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2039-mid-info-open-drag-up-full-horizontal: mid Info; open; drag up; full OB', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    otSidebarDump().then((before) => {
      const infoTopBefore = before.infoTop ?? 0;
      expect(infoTopBefore, 'Info Y before mid drag').to.be.greaterThan(0);

      dragInfoHeader(INFO_MID_DRAG_PX);
      assertOrderBookLayoutSettled();

      otSidebarDump().then((mid) => {
        const infoTopMid = mid.infoTop ?? 0;
        // Mid = moved down from load (bottom may stay page-docked while height shrinks).
        expect(infoTopMid, 'Info parked below load Y').to.be.greaterThan(
          infoTopBefore + 24,
        );

        clickObHeader();
        waitOrderBookExpandedWalls();
        assertOrderBookLayoutSettled();
        assertInfoPackedUnderOrderBook();

        otSidebarDump().then((afterOpen) => {
          expect(
            afterOpen.infoTop ?? 0,
            'open must not push mid Info further down',
          ).to.be.closeTo(infoTopMid, 4);
        });

        assertObDragUpOneGestureReachesListFloor();
        waitOrderBookReady();
        assertOrderBookExpandedHealth();
        assertWatchlistTwoAssetsVisible();
        assertInfoPackedUnderOrderBook();

        otSidebarDump().then((atFloor) => {
          expect(
            atFloor.obLeftoverRem ?? 0,
            'no chart-bg void under full OB',
          ).to.be.lessThan(1);
          expect(
            (atFloor.infoTop ?? 0) - (atFloor.obBottom ?? 0),
            'Info flush under full OB (no overlap / gap void)',
          ).to.be.at.most(4);
          expect(
            atFloor.obHeight ?? 0,
            'full OB painted height after climb',
          ).to.be.greaterThan(280);
        });
      });
    });
  });
});
