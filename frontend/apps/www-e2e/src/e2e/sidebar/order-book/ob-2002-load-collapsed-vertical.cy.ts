// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2002 — default start collapsed under list (vertical).
 */

import {
  SEL,
  VIEWPORT_VERTICAL,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
} from '../../../support/sidebar';

const SHOT_ID = '2002-ob-1-load-collapsed-vertical';

describe('sidebar / order-book / ob-2002 load collapsed vertical', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2002-load-collapsed-vertical: dock under list', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_VERTICAL,
    });
    waitAppUiReady();

    cy.get(SEL.orderbook).should(
      'have.class',
      'widgetbar-widget-orderbook--collapsed',
    );
    cy.get('.order-book-panel--expanded').should('not.exist');

    otSidebarDump().then((d) => {
      expect(d.orderBookExpanded, 'OB collapsed').to.eq(false);
      expect(d.obTop, 'OB under list').to.be.at.least((d.listBottom ?? 0) - 2);
      expect(d.obHeight ?? 0, 'collapsed chrome height').to.be.at.most(56);
    });
  });
});
