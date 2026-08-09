// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2006 — expand then collapse in place; header Y unchanged (vertical).
 */

import {
  VIEWPORT_VERTICAL,
  clickObHeader,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitOrderBookExpandedWalls,
} from '../../../support/sidebar';

const SHOT_ID = '2006-ob-1-collapse-in-place-vertical';
const Y_TOL_PX = 4;

describe('sidebar / order-book / ob-2006 collapse in place vertical', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2006-collapse-in-place-vertical: expand then collapse keeps OB Y', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_VERTICAL,
    });
    waitAppUiReady();

    otSidebarDump().then((before) => {
      const obY = before.obTop ?? 0;
      expect(before.orderBookExpanded, 'OB starts collapsed').to.eq(false);

      clickObHeader();
      waitOrderBookExpandedWalls();

      otSidebarDump().then((open) => {
        expect(open.orderBookExpanded, 'OB expanded').to.eq(true);
        expect(open.obTop ?? 0, 'OB Y after expand').to.be.closeTo(
          obY,
          Y_TOL_PX,
        );
      });

      clickObHeader();
      cy.get('.order-book-panel--expanded').should('not.exist');

      otSidebarDump().then((closed) => {
        expect(closed.orderBookExpanded, 'OB collapsed again').to.eq(false);
        expect(closed.obTop ?? 0, 'OB Y after collapse in place').to.be.closeTo(
          obY,
          Y_TOL_PX,
        );
      });
    });
  });
});
