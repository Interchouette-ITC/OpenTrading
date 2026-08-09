// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2023 — Info drag folds OB to walls then restores full book (horizontal).
 * Info stays open → drag to bottom → open OB → drag Info to top → walls only →
 * drag Info to bottom → full OB. OB header Y stable mid-gesture + at end.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertInfoDraggedToBottomMin,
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
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID = '2023-ob-1-info-drag-walls-fold-expanded-start-horizontal';
const INFO_DRAG_DOWN_PX = 520;

describe('sidebar / order-book / ob-2023 info drag walls fold expanded start horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2023-info-drag-walls-fold-expanded-start-horizontal: walls then full; OB Y stable', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    dragInfoHeader(INFO_DRAG_DOWN_PX);
    assertInfoDraggedToBottomMin();

    clickObHeader();
    waitOrderBookReady();
    assertOrderBookExpandedHealth();

    otSidebarDump().then((afterOpen) => {
      const obY = afterOpen.obTop ?? 0;
      expect(obY, 'OB header Y after open').to.be.greaterThan(0);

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
      assertInfoDraggedToBottomMin();
      assertOrderBookExpandedHealth();
      assertOrderBookHeaderYStable(obY);
    });

    cy.screenshotUi('OB', SHOT_ID);
  });
});
