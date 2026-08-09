// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * info-1011 — collapse → drag-down → expand → drag-up → collapse → drag-up max
 * must recover content-fit Y (horizontal).
 */

import {
  SEL,
  VIEWPORT_HORIZONTAL,
  assertInfoCollapsedInPlace,
  assertInfoExpandedAtTop,
  assertInfoPackedUnderOrderBook,
  assertOrderBookHeaderVisible,
  assertOrderBookSlotStable,
  assertWatchlistFiveAssetsVisible,
  clickInfoHeader,
  dragInfoHeaderExpectObStable,
  orderBookSlotBaseline,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '1011-info-1-collapse-drag-expand-return-content-fit-horizontal';
const DRAG_DOWN_PX = 8 * 16;
const EXPAND_DRAG_UP_PX = -(12 * 16);
const COLLAPSED_DRAG_UP_PX = -(40 * 16);

describe('sidebar / information / info-1011 return-content-fit horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('Info', SHOT_ID);
  });

  it('info-1011-collapse-drag-expand-return-content-fit-horizontal: drag-up recovers content-fit Y', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();
    cy.get(SEL.detailHeader).should('be.visible');
    cy.get(SEL.stats).should('be.visible');
    otSidebarDump().then((before) => {
      const yMaxTop = before.infoTop ?? 0;
      const contentFitRem = before.infoLayout?.contentFitRem ?? 0;
      const measuredRem = before.infoLayout?.measuredContentRem ?? 0;
      const obBaseline = orderBookSlotBaseline(before);
      cy.log(
        `[info-1011] load Y max: infoTop=${yMaxTop} contentFitRem=${contentFitRem} measuredContentRem=${measuredRem}`,
      );
      expect(yMaxTop, 'load chrome at Y max').to.be.greaterThan(0);
      expect(contentFitRem, 'content-fit height').to.be.greaterThan(2.5);

      clickInfoHeader();
      assertInfoCollapsedInPlace(yMaxTop);
      assertOrderBookSlotStable(obBaseline);
      dragInfoHeaderExpectObStable(DRAG_DOWN_PX, obBaseline);
      otSidebarDump().then((afterDown) => {
        const midTop = afterDown.infoTop ?? 0;
        cy.log(
          `[info-1011] after collapse→drag-down: infoTop=${midTop} deltaFromYMax=${Math.round(midTop - yMaxTop)}px`,
        );
        expect(midTop, 'moved below content-fit Y').to.be.greaterThan(
          yMaxTop + 40,
        );

        clickInfoHeader();
        assertInfoExpandedAtTop(midTop);
        assertOrderBookSlotStable(obBaseline);
        dragInfoHeaderExpectObStable(EXPAND_DRAG_UP_PX, obBaseline);
        otSidebarDump().then((afterExpandUp) => {
          cy.log(
            `[info-1011] after expand→drag-up: infoTop=${afterExpandUp.infoTop} heightRem=${afterExpandUp.infoLayout?.detailHeightRem}`,
          );

          const expandUpTop = afterExpandUp.infoTop ?? 0;
          clickInfoHeader();
          assertInfoCollapsedInPlace(expandUpTop);
          assertOrderBookSlotStable(obBaseline);
          dragInfoHeaderExpectObStable(COLLAPSED_DRAG_UP_PX, obBaseline);
          otSidebarDump().then((afterUp) => {
            const endTop = afterUp.infoTop ?? 0;
            cy.log(
              `[info-1011] after collapsed drag-up max: infoTop=${endTop} vs Y max=${yMaxTop} deltaPx=${Math.round(endTop - yMaxTop)}`,
            );
            expect(
              endTop,
              'collapsed drag-up returns to content-fit Y',
            ).to.be.closeTo(yMaxTop, 8);
            expect(endTop, 'does not pass above content-fit Y').to.be.at.least(
              yMaxTop - 4,
            );
            assertOrderBookHeaderVisible();
            assertInfoPackedUnderOrderBook();
            assertOrderBookSlotStable(obBaseline);
            assertWatchlistFiveAssetsVisible();
          });
        });
      });
    });
    cy.screenshotUi('Info', SHOT_ID);
  });
});
