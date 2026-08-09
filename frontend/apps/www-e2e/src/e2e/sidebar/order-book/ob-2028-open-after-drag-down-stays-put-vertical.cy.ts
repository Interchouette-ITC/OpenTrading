// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2028 — vertical twin of ob-2026: walls-only on open after drag-down to Info.
 */

import {
  VIEWPORT_VERTICAL,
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

const SHOT_ID = '2028-ob-1-open-after-drag-down-stays-put-vertical';
const INFO_DRAG_DOWN_PX = 900;

describe('sidebar / order-book / ob-2028 open after drag down stays put vertical', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2028-open-after-drag-down-stays-put-vertical: walls-only on open; five assets', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_VERTICAL,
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
        expect(
          afterDrag.obTop ?? 0,
          'OB moved down toward Info',
        ).to.be.greaterThan(obYBefore + 24);
        expect(
          afterDrag.listLeftoverRem ?? 0,
          'drag-down parks room as list-leftover',
        ).to.be.greaterThan(2);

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
