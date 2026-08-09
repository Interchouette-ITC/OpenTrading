// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2043 — basic: load (Info expanded) → open OB must paint walls-only with
 * both Offer (Ask) and Demand (Bid) walls visible. Info Y/height stay put.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertInfoPackedUnderOrderBook,
  assertOrderBookLayoutSettled,
  assertOrderBookWallsOnlyFolded,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '2043-ob-1-load-open-both-walls-horizontal';
const INFO_Y_TOL_PX = 1;

describe('sidebar / order-book / ob-2043 load open both walls horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2043-load-open-both-walls-horizontal: open shows Offer and Demand; Info Y stable', () => {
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
      expect(before.detailExpanded, 'Info expanded at load').to.eq(true);
      expect(infoTopBefore, 'Info Y before open').to.be.greaterThan(0);

      clickObHeader();
      assertOrderBookLayoutSettled();
      assertOrderBookWallsOnlyFolded();
      assertInfoPackedUnderOrderBook();

      otSidebarDump().then((after) => {
        expect(after.detailExpanded, 'Info still expanded').to.eq(true);
        expect(
          after.infoTop ?? 0,
          'open must not move Information top',
        ).to.be.closeTo(infoTopBefore, INFO_Y_TOL_PX);
        expect(
          after.infoBottom ?? 0,
          'open must not move Information bottom',
        ).to.be.closeTo(infoBottomBefore, INFO_Y_TOL_PX);
        expect(
          after.infoHeight ?? 0,
          'open must not shrink Information height',
        ).to.be.closeTo(infoHeightBefore, INFO_Y_TOL_PX);
        expect(
          after.obHeight ?? 0,
          'open reached walls-only painted height',
        ).to.be.greaterThan(90);
      });
    });
  });
});
