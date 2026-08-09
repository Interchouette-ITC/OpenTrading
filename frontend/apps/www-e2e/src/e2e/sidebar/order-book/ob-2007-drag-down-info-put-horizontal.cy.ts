// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2007 — drag OB down after open: Information stays put (no push).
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

const SHOT_ID = '2007-ob-1-drag-down-info-put-horizontal';
const INFO_Y_TOL_PX = 1;
const OB_DRAG_DOWN_PX = 8 * 16;

describe('sidebar / order-book / ob-2007 drag down info put horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2007-drag-down-info-put-horizontal: OB down keeps Info Y', () => {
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
      expect(before.orderBookExpanded, 'OB expanded').to.eq(true);
      expect(infoTop, 'Info Y before drag').to.be.greaterThan(0);

      dragObHeaderExpectInfoYStable(OB_DRAG_DOWN_PX, infoTop, {
        tolerancePx: INFO_Y_TOL_PX,
      }).then(() => {
        assertOrderBookLayoutSettled();
        otSidebarDump().should((after) => {
          expect(after.infoTop ?? 0, 'Info Y after drag-down').to.be.closeTo(
            infoTop,
            INFO_Y_TOL_PX,
          );
        });
      });
    });
  });
});
