// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** Vertical counterpart of ob-2037: no intermediate pin during one down-drag. */

import {
  VIEWPORT_VERTICAL,
  assertInfoCollapsedAtPageBottom,
  assertInfoPackedUnderOrderBook,
  assertOrderBookLayoutSettled,
  assertOrderBookTouchingInfo,
  assertOrderBookWallsOnlyFolded,
  assertWatchlistFiveAssetsVisible,
  assertWatchlistTwoAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  dragObHeaderOneGesture,
  dragObHeaderToListFloor,
  dragObHeaderToTouchInfo,
  ensureInfoCollapsed,
  ensureOrderBookCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID = '2037-ob-1-floor-open-one-gesture-down-walls-vertical';

describe('sidebar / order-book / ob-2037 floor open one gesture down walls vertical', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2037-vertical: one down gesture leaves the list floor and reaches both walls', () => {
    visitSidebar({ clearLayout: true, viewport: VIEWPORT_VERTICAL });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    ensureInfoCollapsed();
    dragInfoHeader(VIEWPORT_VERTICAL.height);
    assertInfoCollapsedAtPageBottom();

    ensureOrderBookCollapsed();
    dragObHeaderToTouchInfo();
    assertOrderBookTouchingInfo();
    dragObHeaderToListFloor();
    assertWatchlistTwoAssetsVisible();

    clickObHeader();
    waitOrderBookReady();
    assertOrderBookLayoutSettled();
    assertWatchlistTwoAssetsVisible();

    otSidebarDump().then((atFloorOpen) => {
      expect(
        atFloorOpen.listCompressRem,
        'list compressed before down-drag',
      ).to.be.greaterThan(1);

      // Size travel from the vertical slot instead of the horizontal 40rem.
      dragObHeaderOneGesture(atFloorOpen.obHeight! + 64, 48);
      assertOrderBookLayoutSettled();
      assertOrderBookWallsOnlyFolded();
      assertOrderBookTouchingInfo();
      assertInfoPackedUnderOrderBook();
      assertWatchlistFiveAssetsVisible();

      otSidebarDump().then((afterDown) => {
        expect(
          afterDown.obHeight,
          'one gesture reaches walls-only',
        ).to.be.lessThan(140);
        expect(
          afterDown.listCompressRem,
          'fold releases list compression',
        ).to.be.lessThan(1);
        expect(
          afterDown.obTop,
          'OB leaves list floor without another gesture',
        ).to.be.greaterThan(atFloorOpen.obTop! + 48);
      });
    });
  });
});
