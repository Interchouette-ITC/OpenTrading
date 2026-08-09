// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2009 — short expanded slot: Mid stays in painted box; body not over Info.
 */

import {
  SEL,
  VIEWPORT_HORIZONTAL,
  assertOrderBookExpandedHealth,
  assertOrderBookLayoutSettled,
  clickObHeader,
  dragInfoHeader,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID = '2009-ob-1-short-slot-mid-clip-horizontal';
const INFO_DRAG_DOWN_PX = 520;
const INFO_DRAG_UP_PX = -(4 * 16);

describe('sidebar / order-book / ob-2009 short slot mid clip horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2009-short-slot-mid-clip-horizontal: Mid visible in shorter slot', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();

    // Full book first, then light Info reclaim to shorten the OB slot.
    dragInfoHeader(INFO_DRAG_DOWN_PX);
    clickObHeader();
    waitOrderBookReady();
    assertOrderBookLayoutSettled();

    dragInfoHeader(INFO_DRAG_UP_PX);
    waitOrderBookReady();
    assertOrderBookLayoutSettled();

    otSidebarDump().then((d) => {
      expect(d.orderBookExpanded, 'OB expanded').to.eq(true);
      expect(d.infoTop ?? 0, 'Info above OB bottom').to.be.at.least(
        (d.obBottom ?? 0) - 2,
      );
    });

    cy.get(SEL.orderbookMid).should('be.visible');
    assertOrderBookExpandedHealth();
  });
});
