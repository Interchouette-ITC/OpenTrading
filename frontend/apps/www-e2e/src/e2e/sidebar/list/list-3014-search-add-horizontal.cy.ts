// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * list-3014 — Search tab: stub hit → Add to watchlist → row appears (restore).
 */

import {
  SEL,
  VIEWPORT_HORIZONTAL,
  assertWatchlistFiveAssetsVisible,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';
import {
  addSymbolViaSearch,
  closeMarketPicker,
  openMarketPickerFromSidebar,
} from '../../../support/market-picker';

const SHOT_ID = '3014-list-1-search-add-horizontal';

describe('sidebar / list / list-3014 search add horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('List', SHOT_ID);
  });

  it('list-3014-search-add-horizontal: SOLUSDT via search then remove', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    openMarketPickerFromSidebar();
    addSymbolViaSearch('SOL', 'SOL');
    closeMarketPicker();

    cy.get(SEL.watchlistRow).should('have.length', 6);
    cy.get(SEL.watchlistRow)
      .filter(':contains("SOLUSDT")')
      .should('have.length.at.least', 1);

    cy.contains(SEL.watchlistRow, 'SOLUSDT')
      .find('button[aria-label="Remove SOLUSDT from watchlist"]')
      .click({ force: true });
    cy.get(SEL.watchlistRow).should('have.length', 5);
    assertWatchlistFiveAssetsVisible();

    cy.screenshotUi('List', SHOT_ID);
  });
});
