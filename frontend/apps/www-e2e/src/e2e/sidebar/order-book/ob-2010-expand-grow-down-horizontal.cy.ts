// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2010 — expand with room below prefers grow-down (header Y unchanged).
 */

import {
  VIEWPORT_HORIZONTAL,
  assertOrderBookExpandedHealth,
  assertOrderBookLayoutSettled,
  clickObHeader,
  dragInfoHeader,
  ensureInfoCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID = '2010-ob-1-expand-grow-down-horizontal';
const Y_TOL_PX = 4;
const INFO_DRAG_DOWN_PX = 20 * 16;

describe('sidebar / order-book / ob-2010 expand grow down horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2010-expand-grow-down-horizontal: open keeps OB header Y', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();

    ensureInfoCollapsed();
    dragInfoHeader(INFO_DRAG_DOWN_PX);
    assertOrderBookLayoutSettled();

    otSidebarDump().then((before) => {
      const obY = before.obTop ?? 0;
      expect(before.orderBookExpanded, 'OB starts collapsed').to.eq(false);
      expect(before.detailExpanded, 'Info collapsed').to.eq(false);
      expect(obY, 'OB Y before expand').to.be.greaterThan(0);

      clickObHeader();
      waitOrderBookReady();
      assertOrderBookLayoutSettled();

      otSidebarDump().then((after) => {
        expect(after.orderBookExpanded, 'OB expanded').to.eq(true);
        expect(after.obTop ?? 0, 'grow-down keeps OB header Y').to.be.closeTo(
          obY,
          Y_TOL_PX,
        );
      });
      assertOrderBookExpandedHealth();
    });
  });
});
