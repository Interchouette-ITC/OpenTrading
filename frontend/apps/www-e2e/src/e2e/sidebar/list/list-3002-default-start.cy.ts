// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Watchlist — default start stack (light theme).
 * Contract: watchlist → order book → information; missing OB keys ⇒ OB collapsed.
 */

import {
  SEL,
  otSidebarDump,
  visitSidebar,
  waitOtSidebarProbe,
} from '../../../support/sidebar';

describe('sidebar / list / list-3002 default start', () => {
  it('paints watchlist above collapsed order book', () => {
    visitSidebar({ clearLayout: true });
    waitOtSidebarProbe();

    cy.get(SEL.watchlist).should('exist');
    cy.get(SEL.watchlistRow, { timeout: 20_000 }).should(
      'have.length.at.least',
      1,
    );
    cy.get(SEL.orderbook).should('exist');
    cy.get(SEL.detail).should('exist');

    otSidebarDump().then((d) => {
      expect(d.orderBookExpanded, 'OB collapsed by default').to.eq(false);
      expect(d.detailExpanded, 'Information expanded by default').to.eq(true);
      expect(d.obHeight, 'collapsed OB height').to.be.closeTo(40, 8);
      expect(d.listBottom, 'list bottom').to.be.a('number');
      expect(d.obTop, 'OB under list').to.be.at.least((d.listBottom ?? 0) - 2);
    });
  });
});
