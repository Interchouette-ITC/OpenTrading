// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * list-3015 — Spot browse + quote pill → add row (restore).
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
  closeMarketPicker,
  openMarketPickerFromSidebar,
  selectMarketPickerTab,
} from '../../../support/market-picker';

const SHOT_ID = '3015-list-1-spot-quote-add-horizontal';

describe('sidebar / list / list-3015 spot quote add horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('List', SHOT_ID);
  });

  it('list-3015-spot-quote-add-horizontal: Spot USDT SOL then remove', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    openMarketPickerFromSidebar();
    selectMarketPickerTab('Spot');
    cy.contains('.market-picker-quotes__pill', 'USDT')
      .should('exist')
      .click({ force: true });
    cy.contains('.market-picker-row', 'SOL', { timeout: 20_000 })
      .should('exist')
      .find('button[aria-label="Add to watchlist"]')
      .click({ force: true });
    closeMarketPicker();

    cy.get(SEL.watchlistRow).should('have.length', 6);
    cy.contains(SEL.watchlistRow, 'SOLUSDT').should('exist');

    cy.contains(SEL.watchlistRow, 'SOLUSDT')
      .find('button[aria-label="Remove SOLUSDT from watchlist"]')
      .click({ force: true });
    cy.get(SEL.watchlistRow).should('have.length', 5);
    assertWatchlistFiveAssetsVisible();

    cy.screenshotUi('List', SHOT_ID);
  });
});
