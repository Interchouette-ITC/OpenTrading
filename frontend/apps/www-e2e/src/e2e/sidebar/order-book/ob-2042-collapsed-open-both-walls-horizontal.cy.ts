// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2042 — basic: load → close Info → open OB must paint walls-only with
 * both Offer (Ask) and Demand (Bid) walls visible (price × size). Info Y
 * stays put.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertOrderBookLayoutSettled,
  assertOrderBookWallsOnlyFolded,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  ensureInfoCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '2042-ob-1-collapsed-open-both-walls-horizontal';
const INFO_Y_TOL_PX = 1;

describe('sidebar / order-book / ob-2042 collapsed open both walls horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2042-collapsed-open-both-walls-horizontal: open shows Offer and Demand walls', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    ensureInfoCollapsed();
    assertOrderBookLayoutSettled();

    otSidebarDump().then((beforeOpen) => {
      const infoTopBefore = beforeOpen.infoTop ?? 0;
      expect(beforeOpen.detailExpanded, 'Info collapsed').to.eq(false);
      expect(infoTopBefore, 'Info Y before open').to.be.greaterThan(0);

      clickObHeader();
      assertOrderBookLayoutSettled();
      assertOrderBookWallsOnlyFolded();

      otSidebarDump().then((afterOpen) => {
        expect(afterOpen.detailExpanded, 'Info still collapsed').to.eq(false);
        expect(
          afterOpen.infoTop ?? 0,
          'open must not move collapsed Info Y',
        ).to.be.closeTo(infoTopBefore, INFO_Y_TOL_PX);
        expect(
          afterOpen.obHeight ?? 0,
          'open reached walls-only painted height',
        ).to.be.greaterThan(90);
      });
    });
  });
});
