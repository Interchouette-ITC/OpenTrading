// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Information — probe + selectors foundation (light theme).
 *
 * Playwright evidence (clean storage): three widgets exist; `__otSidebar.dump`
 * returns geometry. Body content (price/stats) is a separate scenario — do not
 * assert it here until Info height/content contract is stable.
 */

import {
  SEL,
  otSidebarDump,
  visitSidebar,
  waitOtSidebarProbe,
} from '../../../support/sidebar';

describe('sidebar / information / info-1020 probe ready', () => {
  it('default first load: Information expanded without seeding expand key', () => {
    visitSidebar({ clearLayout: true });
    waitOtSidebarProbe();

    cy.get(SEL.detail).should(
      'have.class',
      'widgetbar-widget-detail--expanded',
    );
    otSidebarDump().then((d) => {
      expect(d.detailExpanded, 'detailExpanded default').to.eq(true);
      expect(d.infoHeight ?? 0, 'expanded painted height').to.be.greaterThan(
        80,
      );
    });
  });

  it('exposes dump and section header selectors', () => {
    visitSidebar({ clearLayout: true });
    waitOtSidebarProbe();

    cy.get(SEL.detail).should('exist');
    cy.get(SEL.detailHeader).should('exist');

    otSidebarDump().then((d) => {
      expect(d.infoTop, 'infoTop').to.be.a('number');
      expect(d.infoBottom, 'infoBottom').to.be.a('number');
      expect(d.infoHeight, 'infoHeight').to.be.greaterThan(0);
      expect(d.detailExpanded, 'detailExpanded').to.eq(true);
      expect(d.infoTop! + 1, 'packed under OB').to.be.at.least(d.obBottom ?? 0);
    });
  });
});
