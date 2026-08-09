// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * info-1012 — horizontal: OB stays visible; collapsed drag-up reclaims ob-leftover
 * to content-fit Y without Information passing over Order book.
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

const SHOT_ID = '1012-info-1-horizontal-ob-visible-info-packed';
const DRAG_DOWN_PX = 8 * 16;
const EXPAND_DRAG_UP_PX = -(12 * 16);
const COLLAPSED_DRAG_UP_PX = -(40 * 16);

describe('sidebar / information / info-1012 horizontal OB packed', () => {
  afterEach(() => {
    cy.screenshotUi('Info', SHOT_ID);
  });

  it('info-1012-horizontal-ob-visible-info-packed: drag-up reclaims ob-leftover under OB', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();
    cy.get(SEL.detailHeader).should('be.visible');
    cy.get(SEL.stats).should('be.visible');
    assertOrderBookHeaderVisible();
    assertInfoPackedUnderOrderBook();

    otSidebarDump().then((before) => {
      const yMaxTop = before.infoTop ?? 0;
      const loadMidGap = before.obLeftoverRem ?? 0;
      const obBaseline = orderBookSlotBaseline(before);
      cy.log(
        `[info-1012] load Y max: infoTop=${yMaxTop} obLeftoverRem=${loadMidGap} obBottom=${before.obBottom}`,
      );

      clickInfoHeader();
      assertInfoCollapsedInPlace(yMaxTop);
      assertOrderBookSlotStable(obBaseline);
      dragInfoHeaderExpectObStable(DRAG_DOWN_PX, obBaseline);
      otSidebarDump().then((afterDown) => {
        const midTop = afterDown.infoTop ?? 0;
        expect(midTop, 'moved below content-fit Y').to.be.greaterThan(
          yMaxTop + 40,
        );
        assertOrderBookHeaderVisible();
        assertInfoPackedUnderOrderBook();

        clickInfoHeader();
        assertInfoExpandedAtTop(midTop);
        assertOrderBookSlotStable(obBaseline);
        dragInfoHeaderExpectObStable(EXPAND_DRAG_UP_PX, obBaseline);
        otSidebarDump().then((afterExpandUp) => {
          const expandUpTop = afterExpandUp.infoTop ?? 0;
          clickInfoHeader();
          assertInfoCollapsedInPlace(expandUpTop);
          assertOrderBookSlotStable(obBaseline);
          dragInfoHeaderExpectObStable(COLLAPSED_DRAG_UP_PX, obBaseline);
          otSidebarDump().then((afterUp) => {
            const endTop = afterUp.infoTop ?? 0;
            const endMidGap = afterUp.obLeftoverRem ?? 0;
            expect(
              endTop,
              'collapsed drag-up returns to content-fit Y',
            ).to.be.closeTo(yMaxTop, 8);
            expect(
              endMidGap,
              'ob-leftover reclaimed at content-fit Y',
            ).to.be.lessThan(1);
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
