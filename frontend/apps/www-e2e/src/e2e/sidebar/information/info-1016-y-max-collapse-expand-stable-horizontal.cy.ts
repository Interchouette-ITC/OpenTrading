// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * info-1016 — horizontal: drag OB to top max, drag Information to content-fit
 * Y max; all PERFORMANCE periods (incl. 3M/6M/1Y %) visible; futile drag-up
 * blocked; OB slot stable during Info drags only.
 */

import {
  INFO_PERFORMANCE_BELOW_FOLD,
  SEL,
  VIEWPORT_HORIZONTAL,
  assertInfoChromeAtContentFitYMax,
  assertInfoHeaderBelowOrderBookHeader,
  assertInfoPackedUnderOrderBook,
  assertInfoPerformanceAllVisible,
  assertOrderBookHeaderVisible,
  assertOrderBookSlotStable,
  assertWatchlistFiveAssetsVisible,
  dragInfoHeaderExpectObStable,
  dragOrderBookTopHandleToMax,
  orderBookSlotBaseline,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '1016-info-1-y-max-collapse-expand-stable-horizontal';
const INFO_DRAG_UP_PX = -(60 * 16);
const FUTILE_DRAG_UP_PX = -(12 * 16);

describe('sidebar / information / info-1016 ob-top-max info Y max horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('Info', SHOT_ID);
  });

  it('info-1016-horizontal-ob-top-max: Info at Y max shows all PERFORMANCE', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();
    assertOrderBookHeaderVisible();
    cy.get(SEL.detail).should(
      'have.class',
      'widgetbar-widget-detail--expanded',
    );

    otSidebarDump().then((load) => {
      const obTopBefore = load.obTop ?? 0;
      const infoTopBefore = load.infoTop ?? 0;
      cy.log(
        `[info-1016] load: obTop=${obTopBefore} infoTop=${infoTopBefore} contentFitRem=${load.infoLayout?.contentFitRem}`,
      );

      dragOrderBookTopHandleToMax();
      otSidebarDump().then((afterOb) => {
        const obTopAfter = afterOb.obTop ?? 0;
        cy.log(
          `[info-1016] OB at top max: obTop=${obTopAfter} delta=${Math.round(obTopAfter - obTopBefore)}px`,
        );
        expect(obTopAfter, 'OB moved up to top max').to.be.lessThan(
          obTopBefore - 24,
        );
        const obBaseline = orderBookSlotBaseline(afterOb);

        dragInfoHeaderExpectObStable(INFO_DRAG_UP_PX, obBaseline, {
          watchlist: false,
        });
        otSidebarDump().then((atMax) => {
          const infoTopAtMax = atMax.infoTop ?? 0;
          const infoTopAfterOb = afterOb.infoTop ?? 0;
          cy.log(
            `[info-1016] Info at Y max: infoTop=${infoTopAtMax} afterOb=${infoTopAfterOb} load=${infoTopBefore} heightRem=${atMax.infoLayout?.detailHeightRem} contentFitRem=${atMax.infoLayout?.contentFitRem}`,
          );
          assertInfoChromeAtContentFitYMax();
          assertInfoHeaderBelowOrderBookHeader();
          assertInfoPackedUnderOrderBook();
          assertOrderBookSlotStable(obBaseline);

          for (const period of INFO_PERFORMANCE_BELOW_FOLD) {
            cy.contains(
              `${SEL.performance} ${SEL.performanceLabel}`,
              new RegExp(`^${period}$`),
            )
              .closest('.performance-panel__card')
              .find(SEL.performancePct)
              .should('be.visible');
          }
          assertInfoPerformanceAllVisible();

          dragInfoHeaderExpectObStable(FUTILE_DRAG_UP_PX, obBaseline, {
            watchlist: false,
          });
          otSidebarDump().then((afterFutile) => {
            expect(
              afterFutile.infoTop ?? 0,
              'futile drag-up blocked at Y max',
            ).to.be.closeTo(infoTopAtMax, 8);
            assertOrderBookSlotStable(obBaseline);
          });
        });
      });
    });
    cy.screenshotUi('Info', SHOT_ID);
  });
});
