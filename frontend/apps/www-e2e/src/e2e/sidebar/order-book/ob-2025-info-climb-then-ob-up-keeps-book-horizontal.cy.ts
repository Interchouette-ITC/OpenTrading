// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2025 — Info bottom → open OB → Info climb → OB drag up must keep book
 * visible (no chart-bg blank where the book was). Horizontal.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertInfoDraggedToBottomMin,
  assertOrderBookExpandedHealth,
  assertOrderBookHeaderVisible,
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

const SHOT_ID = '2025-ob-1-info-climb-then-ob-up-keeps-book-horizontal';
const INFO_DRAG_DOWN_PX = 520;

describe('sidebar / order-book / ob-2025 info climb then ob up keeps book horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2025-info-climb-then-ob-up-keeps-book-horizontal: Mid/walls visible after OB drag up', () => {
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

    dragInfoHeader(-(12 * 16));
    assertOrderBookLayoutSettled();
    assertOrderBookHeaderVisible();

    // Prefer a zero-height mid nudge so five assets stay visible; product still
    // must keep walls after a small OB drag-up.
    dragObHeader(-(1 * 16));
    assertOrderBookLayoutSettled();

    assertOrderBookHeaderVisible();
    cy.get('.order-book-panel__walls').should('be.visible');
    cy.contains(
      '.order-book-panel__walls .order-book-panel__wall-label',
      /\(Ask\)/,
    ).should('be.visible');
    cy.get('.order-book-panel--expanded').should('be.visible');
    otSidebarDump().then((d) => {
      expect(
        d.obHeight ?? 0,
        'OB painted height after drag up',
      ).to.be.greaterThan(80);
      expect(
        d.obLeftoverRem ?? 0,
        'no huge void mid after OB drag up',
      ).to.be.lessThan(20);
      expect(
        d.listCompressRem ?? 0,
        'small OB nudge must not floor-compress the list',
      ).to.be.lessThan(2);
    });
    assertWatchlistFiveAssetsVisible();

    cy.screenshotUi('OB', SHOT_ID);
  });
});
