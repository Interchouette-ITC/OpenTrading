// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2001 — default start: OB collapsed under list; light chrome clean.
 */

import {
  SEL,
  VIEWPORT_HORIZONTAL,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
} from '../../../support/sidebar';

const SHOT_ID = '2001-ob-1-load-collapsed-horizontal';

describe('sidebar / order-book / ob-2001 load collapsed horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2001-load-collapsed-horizontal: dock under list; white chrome', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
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

    cy.window().should((win) => {
      expect(win.document.documentElement.getAttribute('data-theme')).to.eq(
        'light',
      );
      const wl = win.document.querySelector(SEL.watchlist) as HTMLElement;
      const ob = win.document.querySelector(SEL.orderbook) as HTMLElement;
      expect(win.getComputedStyle(wl).backgroundColor).to.match(
        /rgb\(255,\s*255,\s*255\)/,
      );
      expect(win.getComputedStyle(ob).backgroundColor).to.match(
        /rgb\(255,\s*255,\s*255\)/,
      );
    });
  });
});
