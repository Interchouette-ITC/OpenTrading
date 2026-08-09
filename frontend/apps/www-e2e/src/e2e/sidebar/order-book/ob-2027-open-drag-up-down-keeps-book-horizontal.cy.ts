// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2027 — Info at bottom + open OB: drag OB up then down must keep walls and
 * five list assets (no blank slot, no floor-compress). Horizontal.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertInfoDraggedToBottomMin,
  assertOrderBookExpandedHealth,
  assertOrderBookLayoutSettled,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  dragObHeader,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID = '2027-ob-1-open-drag-up-down-keeps-book-horizontal';
const INFO_DRAG_DOWN_PX = 520;

describe('sidebar / order-book / ob-2027 open drag up down keeps book horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2027-open-drag-up-down-keeps-book-horizontal: walls + five assets after OB yo-yo', () => {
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
    assertWatchlistFiveAssetsVisible();

    otSidebarDump().then((afterOpen) => {
      const obY = afterOpen.obTop ?? 0;
      expect(obY, 'OB under list after grow-down open').to.be.greaterThan(0);

      // Tiny nudge — any upward drag grows into slack then list compress.
      dragObHeader(-(1 * 16));
      assertOrderBookLayoutSettled();
      cy.get('.order-book-panel__walls').should('be.visible');
      otSidebarDump().then((afterUp) => {
        expect(
          afterUp.listCompressRem ?? 0,
          'tiny OB drag-up must not floor-compress',
        ).to.be.lessThan(1.25);
        expect(afterUp.obHeight ?? 0, 'walls still painted').to.be.greaterThan(
          80,
        );
      });
      assertWatchlistFiveAssetsVisible();

      dragObHeader(3 * 16);
      assertOrderBookLayoutSettled();
      assertOrderBookExpandedHealth();
      assertWatchlistFiveAssetsVisible();

      otSidebarDump().then((afterYoYo) => {
        expect(
          afterYoYo.listCompressRem ?? 0,
          'yo-yo must not floor-compress the list',
        ).to.be.lessThan(2);
        expect(
          afterYoYo.obHeight ?? 0,
          'book still painted after yo-yo',
        ).to.be.greaterThan(80);
        expect(
          afterYoYo.obTop ?? 0,
          'OB header still in the widgetbar',
        ).to.be.greaterThan(0);
      });
    });

    cy.screenshotUi('OB', SHOT_ID);
  });
});
