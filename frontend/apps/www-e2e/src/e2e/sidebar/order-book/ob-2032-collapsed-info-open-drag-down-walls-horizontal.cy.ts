// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2032 — basic: close Info → Info to bottom → open OB (fills mid) →
 * one-gesture drag down must fold to walls-only (not mid-clamp stuck).
 * Same open+drag-down as ob-2017 but Information stays collapsed.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertInfoCollapsedAtPageBottom,
  assertOrderBookLayoutSettled,
  assertOrderBookTouchingInfo,
  assertOrderBookWallsOnlyFolded,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  dragObHeaderOneGesture,
  ensureInfoCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID = '2032-ob-1-collapsed-info-open-drag-down-walls-horizontal';
const INFO_DRAG_DOWN_PX = 800;
/** One gesture must cover open body → walls floor (~32rem on H viewport). */
const OB_DRAG_DOWN_PX = 40 * 16;

describe('sidebar / order-book / ob-2032 collapsed info open drag down walls horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2032-collapsed-info-open-drag-down-walls-horizontal: open then drag-down folds', () => {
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
    assertOrderBookLayoutSettled();
    assertWatchlistFiveAssetsVisible();

    otSidebarDump().then((afterOpen) => {
      const obTopBefore = afterOpen.obTop ?? 0;
      const obHeightBefore = afterOpen.obHeight ?? 0;
      expect(obTopBefore, 'OB under list after open').to.be.greaterThan(0);
      expect(
        obHeightBefore,
        'open grew into mid (taller than walls)',
      ).to.be.greaterThan(140);
      expect(afterOpen.obLeftoverRem ?? 0, 'open consumed mid').to.be.lessThan(1);

      dragObHeaderOneGesture(OB_DRAG_DOWN_PX);
      assertOrderBookLayoutSettled();
      assertOrderBookWallsOnlyFolded();
      assertOrderBookTouchingInfo();
      assertWatchlistFiveAssetsVisible();

      otSidebarDump().then((afterDrag) => {
        expect(
          afterDrag.obHeight ?? 0,
          'drag-down folded painted height',
        ).to.be.lessThan(140);
        expect(
          afterDrag.listLeftoverRem ?? 0,
          'fold parks freed height as list-leftover',
        ).to.be.greaterThan(4);
        expect(
          afterDrag.obTop ?? 0,
          'OB header moved down (not mid-clamp stuck)',
        ).to.be.greaterThan(obTopBefore + 48);
      });
    });

    cy.screenshotUi('OB', SHOT_ID);
  });
});
