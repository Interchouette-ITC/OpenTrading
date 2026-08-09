// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2021 — Info drag folds OB to walls then restores full book (horizontal).
 * Close Info → drag to bottom → open OB → climb Info (OB stays) → walls only →
 * drag Info to bottom → full OB. OB header Y stable + visible throughout.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertCollapsedInfoClimbOverOpenOb,
  assertInfoCollapsedAtPageBottom,
  assertOrderBookExpandedHealth,
  assertOrderBookHeaderYStable,
  assertOrderBookLayoutSettled,
  assertOrderBookWallsOnlyFolded,
  assertWatchlistFiveAssetsVisible,
  assertYSamplesStable,
  clickObHeader,
  dragInfoHeader,
  dragInfoHeaderSampled,
  dragInfoHeaderUntilObWallsOnly,
  ensureInfoCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID = '2021-ob-1-info-drag-walls-fold-collapsed-start-horizontal';
const INFO_DRAG_DOWN_PX = 800;

describe('sidebar / order-book / ob-2021 info drag walls fold collapsed start horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2021-info-drag-walls-fold-collapsed-start-horizontal: walls then full; OB Y stable', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    ensureInfoCollapsed();
    dragInfoHeader(INFO_DRAG_DOWN_PX);
    assertInfoCollapsedAtPageBottom();

    clickObHeader();
    waitOrderBookReady();
    assertOrderBookExpandedHealth();

    otSidebarDump().then((afterOpen) => {
      const obY = afterOpen.obTop ?? 0;
      const infoTopBefore = afterOpen.infoTop ?? 0;
      expect(obY, 'OB header Y after open').to.be.greaterThan(0);

      assertCollapsedInfoClimbOverOpenOb({
        infoTopBeforePx: infoTopBefore,
        obTopPx: obY,
      });

      dragInfoHeaderUntilObWallsOnly({ expectObTopPx: obY });
      assertOrderBookLayoutSettled();
      assertOrderBookWallsOnlyFolded();
      assertOrderBookHeaderYStable(obY);

      dragInfoHeaderSampled(INFO_DRAG_DOWN_PX, 16).then(({ obTops }) => {
        assertYSamplesStable(
          obTops,
          Math.round(obY),
          4,
          'OB top during Info drag-down restore',
        );
      });
      assertOrderBookLayoutSettled();
      assertOrderBookExpandedHealth();
      assertOrderBookHeaderYStable(obY);
      assertWatchlistFiveAssetsVisible();
    });

    cy.screenshotUi('OB', SHOT_ID);
  });
});
