// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2030 — vertical twin of ob-2025: Info climb then OB nudge up keeps book.
 */

import {
  VIEWPORT_VERTICAL,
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

const SHOT_ID = '2030-ob-1-info-climb-then-ob-up-keeps-book-vertical';
const INFO_DRAG_DOWN_PX = 900;

describe('sidebar / order-book / ob-2030 info climb then ob up keeps book vertical', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2030-info-climb-then-ob-up-keeps-book-vertical: Mid/walls visible after OB drag up', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_VERTICAL,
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
        d.listCompressRem ?? 0,
        'small OB nudge must not floor-compress the list',
      ).to.be.lessThan(2);
    });
    assertWatchlistFiveAssetsVisible();

    cy.screenshotUi('OB', SHOT_ID);
  });
});
