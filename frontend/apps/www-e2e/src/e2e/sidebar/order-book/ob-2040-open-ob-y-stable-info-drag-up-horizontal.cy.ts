// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2040 — park mid under content-fit Info → open OB must not nudge OB header
 * Y (grow-down); then Info drag-up must raise Info Y (never jump down) while OB
 * Y stays put mid-gesture.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertInfoPackedUnderOrderBook,
  assertOrderBookLayoutSettled,
  assertWatchlistFiveAssetsVisible,
  assertYSamplesStable,
  clickObHeader,
  dragInfoHeader,
  dragInfoHeaderSampled,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookExpandedWalls,
} from '../../../support/sidebar';

const SHOT_ID = '2040-ob-1-open-ob-y-stable-info-drag-up-horizontal';
/** Pixel-tight: open must not nudge OB header even a couple of pixels. */
const OPEN_OB_Y_TOL_PX = 1;
/** Park mid under content-fit Information so open can grow-down in place. */
const INFO_PARK_MID_PX = 8 * 16;
/** Info drag-up must climb; never jump down. */
const INFO_DRAG_UP_PX = -(12 * 16);

describe('sidebar / order-book / ob-2040 open ob y stable info drag up horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2040-open-ob-y-stable-info-drag-up-horizontal: open keeps OB Y; Info drag-up climbs', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    // Load content-fits Info into mid; park mid so open grow-down keeps OB Y.
    dragInfoHeader(INFO_PARK_MID_PX);
    assertOrderBookLayoutSettled();

    otSidebarDump().then((beforeOpen) => {
      const obTopBefore = beforeOpen.obTop ?? 0;
      const infoTopBefore = beforeOpen.infoTop ?? 0;
      expect(obTopBefore, 'OB Y before open').to.be.greaterThan(0);
      expect(infoTopBefore, 'Info Y before open').to.be.greaterThan(0);
      expect(
        (beforeOpen.infoTop ?? 0) - (beforeOpen.obBottom ?? 0),
        'mid parked under Information for grow-down open',
      ).to.be.greaterThan(48);

      clickObHeader();
      waitOrderBookExpandedWalls();
      assertOrderBookLayoutSettled();
      assertInfoPackedUnderOrderBook();

      otSidebarDump().then((afterOpen) => {
        const obTopAfterOpen = afterOpen.obTop ?? 0;
        const infoTopAfterOpen = afterOpen.infoTop ?? 0;
        expect(
          obTopAfterOpen,
          'open must not nudge OB header Y (grow-down in place)',
        ).to.be.closeTo(obTopBefore, OPEN_OB_Y_TOL_PX);
        expect(
          infoTopAfterOpen,
          'open must not move Information Y',
        ).to.be.closeTo(infoTopBefore, OPEN_OB_Y_TOL_PX);

        dragInfoHeaderSampled(INFO_DRAG_UP_PX, 24).then(
          ({ infoTops, obTops }) => {
            assertYSamplesStable(
              obTops,
              Math.round(obTopAfterOpen),
              OPEN_OB_Y_TOL_PX,
              'OB top during Info drag-up',
            );
            expect(
              infoTops[infoTops.length - 1] ?? 0,
              'Info drag-up must raise Info Y mid-gesture',
            ).to.be.at.most(infoTopAfterOpen - 24);
            assertOrderBookLayoutSettled();
            assertInfoPackedUnderOrderBook();

            otSidebarDump().then((afterInfoUp) => {
              expect(
                afterInfoUp.infoTop ?? 0,
                'Info drag-up end raises Info Y',
              ).to.be.at.most(infoTopAfterOpen - 24);
              expect(
                afterInfoUp.obTop ?? 0,
                'Info drag end OB header Y',
              ).to.be.closeTo(obTopAfterOpen, OPEN_OB_Y_TOL_PX);
            });
          },
        );
      });
    });
  });
});
