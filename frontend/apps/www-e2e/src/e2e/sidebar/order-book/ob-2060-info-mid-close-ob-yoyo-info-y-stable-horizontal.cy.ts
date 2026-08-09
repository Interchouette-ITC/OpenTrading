// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2060 — load → Info mid → note Info Y → close Info (Y must not jump) →
 * open OB → drag OB down / up / down. Info Y sampled every move — never moves,
 * never “paints back”.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertOrderBookLayoutSettled,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  dragObHeaderExpectInfoYStable,
  ensureInfoCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookExpandedWalls,
} from '../../../support/sidebar';

const SHOT_ID = '2060-ob-1-info-mid-close-ob-yoyo-info-y-stable-horizontal';
/** Mid park under content-fit Information. */
const INFO_MID_DOWN_PX = 12 * 16;
const INFO_Y_TOL_PX = 1;
const OB_DOWN_PX = 14 * 16;
const OB_UP_PX = -(14 * 16);

describe('sidebar / order-book / ob-2060 info mid close ob yoyo info y stable horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2060-info-mid-close-ob-yoyo-info-y-stable-horizontal: close + OB yo-yo never move Info Y', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    dragInfoHeader(INFO_MID_DOWN_PX);
    assertOrderBookLayoutSettled();

    otSidebarDump().then((afterInfoMid) => {
      const infoY0 = afterInfoMid.infoTop ?? 0;
      expect(infoY0, 'Info Y after mid drag').to.be.greaterThan(0);
      expect(afterInfoMid.detailExpanded, 'Info expanded at mid').to.eq(true);
      expect(
        (afterInfoMid.infoTop ?? 0) - (afterInfoMid.obBottom ?? 0),
        'mid under Information before close',
      ).to.be.greaterThan(48);

      ensureInfoCollapsed();
      assertOrderBookLayoutSettled();

      otSidebarDump().then((afterClose) => {
        expect(afterClose.detailExpanded, 'Info collapsed').to.eq(false);
        expect(
          afterClose.infoTop ?? 0,
          'close Info must keep header Y (no min-height+leftover double-count)',
        ).to.be.closeTo(infoY0, INFO_Y_TOL_PX);
        expect(
          afterClose.infoLeftoverRem ?? 0,
          'collapse parks body as info-leftover',
        ).to.be.greaterThan(4);

        const infoY1 = afterClose.infoTop ?? 0;
        clickObHeader();
        waitOrderBookExpandedWalls();
        assertOrderBookLayoutSettled();

        otSidebarDump().then((afterOpen) => {
          expect(afterOpen.orderBookExpanded, 'OB expanded').to.eq(true);
          expect(
            afterOpen.infoTop ?? 0,
            'open OB must not move Info Y',
          ).to.be.closeTo(infoY1, INFO_Y_TOL_PX);
        });

        dragObHeaderExpectInfoYStable(OB_DOWN_PX, infoY1, {
          tolerancePx: INFO_Y_TOL_PX,
          steps: 28,
        });
        assertOrderBookLayoutSettled();
        otSidebarDump().then((afterDown) => {
          expect(afterDown.infoTop ?? 0, 'after OB down Info Y').to.be.closeTo(
            infoY1,
            INFO_Y_TOL_PX,
          );
        });

        dragObHeaderExpectInfoYStable(OB_UP_PX, infoY1, {
          tolerancePx: INFO_Y_TOL_PX,
          steps: 28,
        });
        assertOrderBookLayoutSettled();
        otSidebarDump().then((afterUp) => {
          expect(afterUp.infoTop ?? 0, 'after OB up Info Y').to.be.closeTo(
            infoY1,
            INFO_Y_TOL_PX,
          );
        });

        dragObHeaderExpectInfoYStable(OB_DOWN_PX, infoY1, {
          tolerancePx: INFO_Y_TOL_PX,
          steps: 28,
        });
        assertOrderBookLayoutSettled();
        otSidebarDump().then((afterDown2) => {
          expect(
            afterDown2.infoTop ?? 0,
            'after second OB down Info Y',
          ).to.be.closeTo(infoY1, INFO_Y_TOL_PX);
          expect(
            afterDown2.infoLeftoverRem ?? 0,
            'info-leftover park still present (not shed/restored)',
          ).to.be.greaterThan(1);
        });
      });
    });
  });
});
