// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2029 — collapsed Info at bottom → collapsed OB dragged to Info → open OB
 * must grow upward to walls-only minimum (header must not jump down under the
 * list), then drag-up must restore full OB visibility.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertInfoCollapsedAtPageBottom,
  assertObDragUpOneGestureReachesListFloor,
  assertOrderBookExpandedHealth,
  assertOrderBookLayoutSettled,
  assertOrderBookTouchingInfo,
  assertOrderBookWallsOnlyFolded,
  assertWatchlistFiveAssetsVisible,
  assertWatchlistTwoAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  dragObHeaderToTouchInfo,
  ensureInfoCollapsed,
  ensureOrderBookCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '2029-ob-1-collapsed-open-walls-up-horizontal';
const INFO_DRAG_DOWN_PX = 800;

describe('sidebar / order-book / ob-2029 collapsed open walls up horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2029-collapsed-open-walls-up-horizontal: walls-only then drag-up full OB', () => {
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
    assertWatchlistFiveAssetsVisible();

    otSidebarDump().then((beforeDrag) => {
      const obYBeforeDrag = beforeDrag.obTop ?? 0;
      expect(
        obYBeforeDrag,
        'collapsed OB Y before drag-down',
      ).to.be.greaterThan(0);

      dragObHeaderToTouchInfo();
      assertOrderBookTouchingInfo();

      otSidebarDump().then((beforeOpen) => {
        const obYAtInfo = beforeOpen.obTop ?? 0;
        expect(obYAtInfo, 'OB moved down toward Info').to.be.greaterThan(
          obYBeforeDrag + 24,
        );
        expect(
          beforeOpen.listLeftoverRem ?? 0,
          'drag-down parks room as list-leftover',
        ).to.be.greaterThan(4);

        clickObHeader();
        assertOrderBookLayoutSettled();
        assertOrderBookWallsOnlyFolded();
        assertOrderBookTouchingInfo();
        assertWatchlistFiveAssetsVisible();

        otSidebarDump().then((afterOpen) => {
          const obYAfter = afterOpen.obTop ?? 0;
          expect(
            obYAfter,
            'open must not jump OB header down under the list',
          ).to.be.at.most(obYAtInfo + 4);
          expect(
            afterOpen.listCompressRem ?? 0,
            'open must not compress list to floor',
          ).to.be.lessThan(1);
          expect(
            afterOpen.listLeftoverRem ?? 0,
            'open grows up into slack; slack remains',
          ).to.be.greaterThan(1);
          expect(
            afterOpen.obHeight ?? 0,
            'walls-only painted height',
          ).to.be.lessThan(140);
        });

        assertObDragUpOneGestureReachesListFloor();
        assertOrderBookExpandedHealth();
        assertWatchlistTwoAssetsVisible();
        otSidebarDump().then((atFloor) => {
          const listBottom = atFloor.listBottom ?? 0;
          const obTop = atFloor.obTop ?? 0;
          expect(
            obTop - listBottom,
            'OB header docked just under list at floor',
          ).to.be.lessThan(56);
        });
      });
    });

    cy.screenshotUi('OB', SHOT_ID);
  });
});
