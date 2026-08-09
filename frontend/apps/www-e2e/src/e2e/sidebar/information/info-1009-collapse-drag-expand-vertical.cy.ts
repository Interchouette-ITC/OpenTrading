// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * info-1009 — collapse, drag down a bit, expand in place (vertical).
 */

import {
  SEL,
  VIEWPORT_VERTICAL,
  assertInfoCollapsedInPlace,
  assertInfoExpandedAtTop,
  clickInfoHeader,
  dragInfoHeader,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '1009-info-2-collapse-drag-expand-vertical';
const DRAG_DOWN_PX = 5 * 16;

describe('sidebar / information / info-1009 collapse-drag-expand vertical', () => {
  afterEach(() => {
    cy.screenshotUi('Info', SHOT_ID);
  });

  it('info-1009-collapse-drag-expand-vertical: expand keeps dragged header Y', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_VERTICAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    cy.get(SEL.detailHeader).should('be.visible');
    cy.get(SEL.stats).should('be.visible');
    cy.get(SEL.performance).should('be.visible');
    otSidebarDump().then((before) => {
      const startTop = before.infoTop ?? 0;
      clickInfoHeader();
      assertInfoCollapsedInPlace(startTop);
      dragInfoHeader(DRAG_DOWN_PX);
      otSidebarDump().then((dragged) => {
        const draggedTop = dragged.infoTop ?? 0;
        expect(draggedTop, 'collapsed moved down ~5rem').to.be.closeTo(
          startTop + DRAG_DOWN_PX,
          12,
        );
        clickInfoHeader();
        assertInfoExpandedAtTop(draggedTop);
        cy.get(SEL.stats).should('be.visible');
        cy.get(SEL.performance).should('be.visible');
      });
    });
    cy.screenshotUi('Info', SHOT_ID);
  });
});
