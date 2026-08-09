// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * info-1019 — header click toggles; header drag does not toggle (horizontal).
 */

import {
  SEL,
  VIEWPORT_HORIZONTAL,
  clickInfoHeader,
  dragInfoHeader,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '1019-info-1-click-vs-drag-horizontal';

describe('sidebar / information / info-1019 click vs drag horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('Info', SHOT_ID);
  });

  it('info-1019-click-vs-drag-horizontal: click toggles; drag moves without toggle', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    cy.get(SEL.detailHeader).should('be.visible');
    cy.get(SEL.stats).should('be.visible');

    otSidebarDump().then((load) => {
      expect(load.detailExpanded, 'starts expanded').to.eq(true);
      const loadTop = load.infoTop ?? 0;
      const loadHeight = load.infoHeight ?? 0;

      clickInfoHeader();
      otSidebarDump().then((collapsed) => {
        expect(collapsed.detailExpanded, 'click collapses').to.eq(false);
        cy.get(SEL.detail).should(
          'have.class',
          'widgetbar-widget-detail--collapsed',
        );
        cy.get(SEL.stats).should('not.exist');

        clickInfoHeader();
        otSidebarDump().then((expandedAgain) => {
          expect(expandedAgain.detailExpanded, 'click expands').to.eq(true);
          cy.get(SEL.detail).should(
            'have.class',
            'widgetbar-widget-detail--expanded',
          );
          cy.get(SEL.stats).should('be.visible');

          dragInfoHeader(120);
          otSidebarDump().then((afterDrag) => {
            expect(
              afterDrag.detailExpanded,
              'drag does not toggle expand',
            ).to.eq(true);
            cy.get(SEL.detail).should(
              'have.class',
              'widgetbar-widget-detail--expanded',
            );
            const afterTop = afterDrag.infoTop ?? 0;
            const afterHeight = afterDrag.infoHeight ?? 0;
            const moved =
              Math.abs(afterTop - loadTop) > 8 ||
              Math.abs(afterHeight - loadHeight) > 8;
            expect(moved, 'drag moves layout').to.eq(true);
          });
        });
      });
    });
    cy.screenshotUi('Info', SHOT_ID);
  });
});
