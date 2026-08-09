// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2004 — expand Mid + depth (vertical).
 */

import {
  VIEWPORT_VERTICAL,
  assertOrderBookExpandedHealth,
  assertOrderBookLayoutSettled,
  assertOrderBookPaintNotClipped,
  clickObHeader,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID = '2004-ob-1-expand-mid-vertical';

describe('sidebar / order-book / ob-2004 expand mid vertical', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2004-expand-mid-vertical: Mid + book health', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_VERTICAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();

    otSidebarDump().then((before) => {
      expect(before.orderBookExpanded, 'OB starts collapsed').to.eq(false);
      const obY = before.obTop ?? 0;

      clickObHeader();
      waitOrderBookReady();
      assertOrderBookLayoutSettled();
      assertOrderBookPaintNotClipped();

      otSidebarDump().then((after) => {
        expect(after.orderBookExpanded, 'OB expanded').to.eq(true);
        expect(after.obTop ?? 0, 'OB header Y stable on expand').to.be.closeTo(
          obY,
          4,
        );
      });
      assertOrderBookExpandedHealth();
    });
  });
});
