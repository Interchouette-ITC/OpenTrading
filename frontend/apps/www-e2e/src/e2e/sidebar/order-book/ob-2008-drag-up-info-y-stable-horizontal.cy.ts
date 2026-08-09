// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2008 — drag OB up toward list after open: Information stays put.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertOrderBookLayoutSettled,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragObHeaderExpectInfoYStable,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookExpandedWalls,
} from '../../../support/sidebar';

const SHOT_ID = '2008-ob-1-drag-up-info-y-stable-horizontal';
const INFO_Y_TOL_PX = 1;
const OB_DRAG_UP_PX = -(10 * 16);

describe('sidebar / order-book / ob-2008 drag up info Y stable horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2008-drag-up-info-y-stable-horizontal: OB up keeps Info Y', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    clickObHeader();
    waitOrderBookExpandedWalls();
    assertOrderBookLayoutSettled();

    otSidebarDump().then((before) => {
      const infoTop = before.infoTop ?? 0;
      const obTopBefore = before.obTop ?? 0;
      expect(before.orderBookExpanded, 'OB expanded').to.eq(true);

      dragObHeaderExpectInfoYStable(OB_DRAG_UP_PX, infoTop, {
        tolerancePx: INFO_Y_TOL_PX,
      }).then(() => {
        assertOrderBookLayoutSettled();
        otSidebarDump().should((after) => {
          expect(after.infoTop ?? 0, 'Info Y after climb').to.be.closeTo(
            infoTop,
            INFO_Y_TOL_PX,
          );
          expect(after.obTop ?? 0, 'OB climbed toward list').to.be.at.most(
            obTopBefore - 24,
          );
        });
      });
    });
  });
});
