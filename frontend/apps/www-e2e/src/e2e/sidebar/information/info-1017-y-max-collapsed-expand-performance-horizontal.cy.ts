// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * info-1017 — horizontal: drag OB to top max, collapse Information, drag chrome
 * to content-fit Y max, expand, all PERFORMANCE % visible.
 */

import {
  SEL,
  VIEWPORT_HORIZONTAL,
  assertInfoChromeAtContentFitYMax,
  assertInfoCollapsedInPlace,
  assertInfoExpandedAtTop,
  assertInfoHeaderBelowOrderBookHeader,
  assertInfoPackedUnderOrderBook,
  assertInfoPerformanceAllVisible,
  assertOrderBookHeaderVisible,
  assertOrderBookSlotStable,
  assertWatchlistFiveAssetsVisible,
  clickInfoHeader,
  dragInfoHeaderExpectObStable,
  dragOrderBookTopHandleToMax,
  orderBookSlotBaseline,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '1017-info-1-y-max-collapsed-expand-performance-horizontal';
const COLLAPSED_DRAG_UP_PX = -(60 * 16);
const FUTILE_COLLAPSED_DRAG_UP_PX = -(12 * 16);

describe('sidebar / information / info-1017 ob-top-max collapsed Y max expand horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('Info', SHOT_ID);
  });

  it('info-1017-horizontal: collapsed chrome at Y max then expand shows PERFORMANCE', () => {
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
      cy.log(
        `[info-1017] load: obTop=${obTopBefore} infoTop=${load.infoTop} contentFitRem=${load.infoLayout?.contentFitRem}`,
      );

      dragOrderBookTopHandleToMax();
      otSidebarDump().then((afterOb) => {
        expect(afterOb.obTop ?? 0, 'OB moved up to top max').to.be.lessThan(
          obTopBefore - 24,
        );
        const obBaseline = orderBookSlotBaseline(afterOb);
        const collapseTop = afterOb.infoTop ?? 0;

        clickInfoHeader();
        assertInfoCollapsedInPlace(collapseTop);
        assertOrderBookSlotStable(obBaseline);

        dragInfoHeaderExpectObStable(COLLAPSED_DRAG_UP_PX, obBaseline, {
          watchlist: false,
        });
        otSidebarDump().then((atMax) => {
          const chromeTopAtMax = atMax.infoTop ?? 0;
          const contentFit = atMax.infoLayout?.contentFitRem ?? 0;
          const gapMax = Math.max(0, contentFit - 2.5);
          cy.log(
            `[info-1017] collapsed Y max: infoTop=${chromeTopAtMax} gapRem=${atMax.infoLayout?.infoLeftoverRem} gapMaxRem=${gapMax} contentFitRem=${contentFit}`,
          );
          expect(atMax.detailExpanded, 'still collapsed').to.eq(false);
          cy.get(SEL.detail).should(
            'have.class',
            'widgetbar-widget-detail--collapsed',
          );
          assertInfoChromeAtContentFitYMax();
          expect(
            atMax.infoLayout?.infoLeftoverRem ?? 0,
            'info-leftover at content-fit max',
          ).to.be.closeTo(gapMax, 0.15);
          assertInfoHeaderBelowOrderBookHeader();
          assertInfoPackedUnderOrderBook();
          assertOrderBookSlotStable(obBaseline);
          cy.window().should((win) => {
            const page = win.document.querySelector(
              '.widgetbar-page--resizable',
            ) as HTMLElement | null;
            const detail = win.document.querySelector(
              SEL.detail,
            ) as HTMLElement | null;
            expect(page, 'widgetbar page').to.not.eq(null);
            expect(detail, 'detail widget').to.not.eq(null);
            const pageBottom = page!.getBoundingClientRect().bottom;
            const maxTop = pageBottom - contentFit * 16;
            const currentTop = detail!.getBoundingClientRect().top;
            expect(
              currentTop,
              'collapsed chrome top equals computed maxY',
            ).to.be.closeTo(maxTop, 2);
          });

          dragInfoHeaderExpectObStable(
            FUTILE_COLLAPSED_DRAG_UP_PX,
            obBaseline,
            {
              watchlist: false,
            },
          );
          otSidebarDump().then((afterFutile) => {
            expect(
              afterFutile.infoTop ?? 0,
              'collapsed futile drag-up blocked at maxY',
            ).to.be.closeTo(chromeTopAtMax, 2);
            assertOrderBookSlotStable(obBaseline);
          });

          clickInfoHeader();
          assertInfoExpandedAtTop(chromeTopAtMax);
          otSidebarDump().then((afterExpandTop) => {
            expect(
              afterExpandTop.infoTop ?? 0,
              'chrome Y unchanged after expand',
            ).to.be.closeTo(chromeTopAtMax, 2);
          });
          waitInfoPaintSettled();
          assertInfoPerformanceAllVisible();
          assertOrderBookSlotStable(obBaseline);
        });
      });
    });
    cy.screenshotUi('Info', SHOT_ID);
  });
});
