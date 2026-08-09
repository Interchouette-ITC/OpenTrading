// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2003 — expand Mid + depth (horizontal).
 * Drag Information to bottom first; OB header Y must stay put; book health.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertOrderBookExpandedHealth,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID = '2003-ob-1-expand-mid-horizontal';
const INFO_DRAG_DOWN_PX = 520;
const OB_Y_TOLERANCE_PX = 4;

describe('sidebar / order-book / ob-2003 expand mid horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2003-expand-mid-horizontal: Info drag; OB Y stable; Mid + book health', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    assertWatchlistFiveAssetsVisible();

    otSidebarDump().then((before) => {
      const obY = before.obTop ?? 0;
      expect(obY, 'OB header Y before Info drag').to.be.greaterThan(0);
      expect(before.orderBookExpanded, 'OB starts collapsed').to.eq(false);

      dragInfoHeader(INFO_DRAG_DOWN_PX);

      otSidebarDump().then((afterDrag) => {
        expect(
          afterDrag.obTop ?? 0,
          'OB header Y unchanged after Info drag',
        ).to.be.closeTo(obY, OB_Y_TOLERANCE_PX);
      });

      clickObHeader();
      waitOrderBookReady();

      otSidebarDump().then((afterExpand) => {
        expect(
          afterExpand.obTop ?? 0,
          'OB header Y unchanged after expand',
        ).to.be.closeTo(obY, OB_Y_TOLERANCE_PX);
        expect(afterExpand.orderBookExpanded, 'OB expanded').to.eq(true);
      });

      assertOrderBookExpandedHealth();
    });

    cy.screenshotUi('OB', SHOT_ID);
  });
});
