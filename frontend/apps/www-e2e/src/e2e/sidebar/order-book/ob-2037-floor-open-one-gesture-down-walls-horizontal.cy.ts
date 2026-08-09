// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2037 — Info bottom → collapsed OB to Info → list floor → open OB →
 * one-gesture drag down must fold to walls-only minimum (must not stay
 * anchored under the list).
 */

import {
  VIEWPORT_HORIZONTAL,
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

const SHOT_ID = '2037-ob-1-floor-open-one-gesture-down-walls-horizontal';
const INFO_DRAG_DOWN_PX = 800;
/** One gesture must cover full floor body → walls (~40rem on H viewport). */
const OB_DRAG_DOWN_PX = 40 * 16;

describe('sidebar / order-book / ob-2037 floor open one gesture down walls horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2037-floor-open-one-gesture-down-walls-horizontal: floor open; one-gesture down → walls', () => {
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
      const obTopBefore = atFloorOpen.obTop ?? 0;
      expect(
        atFloorOpen.listCompressRem ?? 0,
        'list compress spent at floor before drag-down',
      ).to.be.greaterThan(1);
      expect(obTopBefore, 'OB under list after open').to.be.greaterThan(0);

      dragObHeaderOneGesture(OB_DRAG_DOWN_PX);
      assertOrderBookLayoutSettled();
      assertOrderBookWallsOnlyFolded();
      assertOrderBookTouchingInfo();
      assertInfoPackedUnderOrderBook();
      assertWatchlistFiveAssetsVisible();

      otSidebarDump().then((afterDown) => {
        expect(
          afterDown.obHeight ?? 0,
          'one-gesture fold reaches walls-only height',
        ).to.be.lessThan(140);
        expect(
          afterDown.listCompressRem ?? 0,
          'fold releases list-compress',
        ).to.be.lessThan(1);
        expect(
          afterDown.obTop ?? 0,
          'OB must leave list floor in one gesture (not stay anchored)',
        ).to.be.greaterThan(obTopBefore + 48);
      });
    });
  });
});
