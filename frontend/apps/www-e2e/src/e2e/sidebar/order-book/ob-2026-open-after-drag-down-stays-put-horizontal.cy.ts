// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2026 — Info to bottom → drag collapsed OB down → open OB paints walls-only
 * (not full height). Five assets stay; slack parked for later unfold.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertInfoDraggedToBottomMin,
  assertOrderBookLayoutSettled,
  assertOrderBookTouchingInfo,
  assertOrderBookWallsOnlyFolded,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  dragObHeaderToTouchInfo,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '2026-ob-1-open-after-drag-down-stays-put-horizontal';
const INFO_DRAG_DOWN_PX = 520;

describe('sidebar / order-book / ob-2026 open after drag down stays put horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2026-open-after-drag-down-stays-put-horizontal: walls-only on open; five assets', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    dragInfoHeader(INFO_DRAG_DOWN_PX);
    assertInfoDraggedToBottomMin();

    otSidebarDump().then((beforeDrag) => {
      const obYBefore = beforeDrag.obTop ?? 0;
      expect(obYBefore, 'collapsed OB Y before drag').to.be.greaterThan(0);

      dragObHeaderToTouchInfo();
      assertOrderBookTouchingInfo();

      otSidebarDump().then((afterDrag) => {
        const obYAtInfo = afterDrag.obTop ?? 0;
        expect(obYAtInfo, 'OB moved down toward Info').to.be.greaterThan(
          obYBefore + 24,
        );
        expect(
          afterDrag.listLeftoverRem ?? 0,
          'drag-down parks room as list-leftover',
        ).to.be.greaterThan(4);

        clickObHeader();
        assertOrderBookLayoutSettled();
        assertOrderBookWallsOnlyFolded();
        assertWatchlistFiveAssetsVisible();
        assertOrderBookTouchingInfo();

        otSidebarDump().then((afterOpen) => {
          expect(
            afterOpen.listCompressRem ?? 0,
            'open must not compress list to floor',
          ).to.be.lessThan(1);
          expect(
            afterOpen.listLeftoverRem ?? 0,
            'open keeps parked slack for unfold',
          ).to.be.greaterThan(1);
          expect(
            afterOpen.obHeight ?? 0,
            'walls-only painted height',
          ).to.be.lessThan(140);
        });
      });
    });

    cy.screenshotUi('OB', SHOT_ID);
  });
});
