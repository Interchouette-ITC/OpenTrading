// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * info-1014 — horizontal: at content-fit Y max, futile drag-up must not push
 * Information over Order book (header geometry + OB slot stable).
 */

import {
  SEL,
  VIEWPORT_HORIZONTAL,
  assertInfoCollapsedInPlace,
  assertInfoExpandedAtTop,
  assertInfoHeaderBelowOrderBookHeader,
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

const SHOT_ID = '1014-info-1-horizontal-info-never-over-ob';
const DRAG_DOWN_PX = 8 * 16;
const EXPAND_DRAG_UP_PX = -(12 * 16);
const COLLAPSED_DRAG_UP_PX = -(40 * 16);
const FUTILE_DRAG_UP_PX = -(8 * 16);
const OB_COLLAPSED_MIN_PX = 2.5 * 16;

describe('sidebar / information / info-1014 info never over OB horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('Info', SHOT_ID);
  });

  it('info-1014-horizontal-info-never-over-ob: gapMax drag-up does not push OB', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();
    cy.get(SEL.detailHeader).should('be.visible');
    assertOrderBookHeaderVisible();
    assertInfoHeaderBelowOrderBookHeader();

    otSidebarDump().then((before) => {
      const yMaxTop = before.infoTop ?? 0;
      const obBaseline = orderBookSlotBaseline(before);
      clickInfoHeader();
      assertInfoCollapsedInPlace(yMaxTop);
      assertOrderBookSlotStable(obBaseline);
      dragInfoHeaderExpectObStable(DRAG_DOWN_PX, obBaseline);
      otSidebarDump().then((dragged) => {
        clickInfoHeader();
        assertInfoExpandedAtTop(dragged.infoTop ?? 0);
        assertOrderBookSlotStable(obBaseline);
        dragInfoHeaderExpectObStable(EXPAND_DRAG_UP_PX, obBaseline);
        otSidebarDump().then((afterExpandUp) => {
          const expandTop = afterExpandUp.infoTop ?? 0;
          clickInfoHeader();
          assertInfoCollapsedInPlace(expandTop);
          assertOrderBookSlotStable(obBaseline);
          dragInfoHeaderExpectObStable(COLLAPSED_DRAG_UP_PX, obBaseline);

          otSidebarDump().then((atMax) => {
            const gap = atMax.infoLayout?.infoLeftoverRem ?? 0;
            const contentFit = atMax.infoLayout?.contentFitRem ?? 0;
            const gapMax = Math.max(0, contentFit - 2.5);
            cy.log(
              `[info-1014] at Y max: infoTop=${atMax.infoTop} gapRem=${gap} gapMaxRem=${gapMax}`,
            );
            expect(atMax.infoTop ?? 0, 'at content-fit Y').to.be.closeTo(
              yMaxTop,
              8,
            );
            expect(gap, 'info-leftover at max').to.be.closeTo(gapMax, 0.15);
            assertInfoHeaderBelowOrderBookHeader();
            assertOrderBookSlotStable(obBaseline);
            expect(
              atMax.obHeight ?? 0,
              'OB collapsed slot painted',
            ).to.be.at.least(OB_COLLAPSED_MIN_PX - 4);

            dragInfoHeaderExpectObStable(FUTILE_DRAG_UP_PX, obBaseline);
            dragInfoHeaderExpectObStable(FUTILE_DRAG_UP_PX, obBaseline);
            otSidebarDump().then((after) => {
              expect(after.infoTop ?? 0, 'chrome stays at Y max').to.be.closeTo(
                yMaxTop,
                8,
              );
              expect(
                after.infoLayout?.infoLeftoverRem ?? 0,
                'gap stays at max',
              ).to.be.closeTo(gapMax, 0.15);
              assertInfoHeaderBelowOrderBookHeader();
              assertInfoPackedUnderOrderBook();
              assertOrderBookSlotStable(obBaseline);
              assertWatchlistFiveAssetsVisible();
            });
          });
        });
      });
    });
    cy.screenshotUi('Info', SHOT_ID);
  });
});
