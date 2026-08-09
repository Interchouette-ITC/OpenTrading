// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * info-1015 — while ticker is still loading, expanded drag-up cannot grow the
 * loading slot or move chrome Y (measuredContentRem = 0).
 */

import {
  VIEWPORT_HORIZONTAL,
  assertInfoLoadingAtRemMax,
  assertInfoLoadingBlock,
  assertWatchlistFiveAssetsVisible,
  dragInfoHeaderExpectObStable,
  interceptSlowDetailTicker,
  orderBookSlotBaseline,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
} from '../../../support/sidebar';

const SHOT_ID = '1015-info-1-loading-drag-up-clamp-horizontal';
const FUTILE_DRAG_UP_PX = -(40 * 16);

describe('sidebar / information / info-1015 loading drag-up clamp horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('Info', SHOT_ID);
  });

  it('info-1015-horizontal-loading-drag-up-clamp: no growth or Y move before data loads', () => {
    interceptSlowDetailTicker();
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    assertInfoLoadingBlock();
    assertInfoLoadingAtRemMax();
    assertWatchlistFiveAssetsVisible();

    otSidebarDump().then((before) => {
      const loadingInfoTop = before.infoTop ?? 0;
      const loadingHeightRem = before.infoLayout?.detailHeightRem ?? 0;
      const loadingContentFitRem = before.infoLayout?.contentFitRem ?? 0;
      const measuredRem = before.infoLayout?.measuredContentRem ?? 0;
      const obBaseline = orderBookSlotBaseline(before);
      cy.log(
        `[info-1015] loading: infoTop=${loadingInfoTop} heightRem=${loadingHeightRem} contentFitRem=${loadingContentFitRem} measuredContentRem=${measuredRem}`,
      );
      expect(measuredRem, 'content not measured yet').to.be.lessThan(0.5);
      expect(loadingHeightRem, 'loading slot height').to.be.greaterThan(7);
      expect(
        loadingContentFitRem,
        'content-fit equals loading slot while loading',
      ).to.be.closeTo(loadingHeightRem, 0.15);

      dragInfoHeaderExpectObStable(FUTILE_DRAG_UP_PX, obBaseline);
      dragInfoHeaderExpectObStable(FUTILE_DRAG_UP_PX, obBaseline);
      otSidebarDump().should((after) => {
        expect(
          after.infoTop ?? 0,
          'chrome Y unchanged while loading',
        ).to.be.closeTo(loadingInfoTop, 4);
        expect(
          after.infoLayout?.detailHeightRem ?? 0,
          'loading slot height unchanged',
        ).to.be.closeTo(loadingHeightRem, 0.15);
        expect(
          after.infoLayout?.measuredContentRem ?? 0,
          'still not measured',
        ).to.be.lessThan(0.5);
      });
      assertInfoLoadingBlock();
    });
    cy.screenshotUi('Info', SHOT_ID);
  });
});
