// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * info-1018 — expand flag + height persist across reload (horizontal).
 */

import {
  DETAIL_EXPANDED_KEY,
  SEL,
  VIEWPORT_HORIZONTAL,
  assertExpandFlagStored,
  assertInfoCollapsedInPlace,
  assertInfoDraggedToBottomMin,
  clickInfoHeader,
  dragInfoHeader,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '1018-info-1-persist-reload-horizontal';

describe('sidebar / information / info-1018 persist reload horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('Info', SHOT_ID);
  });

  it('info-1018-persist-reload-horizontal: collapsed and height survive reload', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    cy.get(SEL.detailHeader).should('be.visible');
    cy.get(SEL.stats).should('be.visible');

    otSidebarDump().then((before) => {
      const top = before.infoTop ?? 0;
      clickInfoHeader();
      assertInfoCollapsedInPlace(top);
      assertExpandFlagStored(DETAIL_EXPANDED_KEY, '0');

      cy.stubMarketsForSpec();
      cy.reload();
      cy.closeDisclaimer();
      waitAppUiReady();
      cy.get(SEL.detailHeader).should('be.visible');

      cy.get(SEL.detail).should(
        'have.class',
        'widgetbar-widget-detail--collapsed',
      );
      cy.get(SEL.stats).should('not.exist');
      assertExpandFlagStored(DETAIL_EXPANDED_KEY, '0');

      clickInfoHeader();
      waitInfoPaintSettled();
      cy.get(SEL.detail).should(
        'have.class',
        'widgetbar-widget-detail--expanded',
      );
      cy.get(SEL.stats).should('be.visible');
      dragInfoHeader(800);
      assertInfoDraggedToBottomMin();

      otSidebarDump().then((atMin) => {
        const heightRem = atMin.infoLayout?.detailHeightRem ?? 0;
        expect(heightRem, 'non-default height before reload').to.be.greaterThan(
          0,
        );
        assertExpandFlagStored(DETAIL_EXPANDED_KEY, '1');

        cy.stubMarketsForSpec();
        cy.reload();
        cy.closeDisclaimer();
        waitAppUiReady();
        cy.get(SEL.detailHeader).should('be.visible');

        cy.get(SEL.detail).should(
          'have.class',
          'widgetbar-widget-detail--expanded',
        );
        assertExpandFlagStored(DETAIL_EXPANDED_KEY, '1');
        otSidebarDump().then((after) => {
          expect(
            after.infoLayout?.detailHeightRem ?? 0,
            'height restored after reload',
          ).to.be.closeTo(heightRem, 0.15);
          assertInfoDraggedToBottomMin();
        });
      });
    });
    cy.screenshotUi('Info', SHOT_ID);
  });
});
