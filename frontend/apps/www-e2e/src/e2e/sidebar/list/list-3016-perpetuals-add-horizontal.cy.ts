// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * list-3016 — Perpetuals browse adds a perpetual market_type row (restore).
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

const SHOT_ID = '3016-list-1-perpetuals-add-horizontal';
const DETAIL_SELECTION_KEY = 'open-trading.widgetbar.detail-selection';

const PERP_HIT = {
  symbol: 'DOGEUSDT',
  exchange_id: 1,
  exchange: 'Binance',
  base: 'DOGE',
  quote: 'USDT',
  market_type: 'perpetual',
  base_name: 'Dogecoin',
};

describe('sidebar / list / list-3016 perpetuals add horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('List', SHOT_ID);
  });

  it('list-3016-perpetuals-add-horizontal: perpetual DOGE then remove', () => {
    cy.intercept('GET', '**/api/markets/browse*', (req) => {
      const mt = String(req.query['market_type'] ?? '');
      if (mt.toLowerCase().includes('perpetual')) {
        req.reply({ statusCode: 200, body: [PERP_HIT] });
        return;
      }
      req.reply({
        statusCode: 200,
        body: [
          {
            symbol: 'BTCUSDT',
            exchange_id: 1,
            exchange: 'Binance',
            base: 'BTC',
            quote: 'USDT',
            market_type: 'spot',
            base_name: 'Bitcoin',
          },
          {
            symbol: 'SOLUSDT',
            exchange_id: 1,
            exchange: 'Binance',
            base: 'SOL',
            quote: 'USDT',
            market_type: 'spot',
            base_name: 'Solana',
          },
        ],
      });
    }).as('marketBrowsePerp');

    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    openMarketPickerFromSidebar();
    selectMarketPickerTab('Perpetuals');
    cy.contains('.market-picker-row', 'DOGE', { timeout: 20_000 })
      .should('exist')
      .find('button[aria-label="Add to watchlist"]')
      .click({ force: true });
    closeMarketPicker();

    cy.contains('.watchlist-row', 'DOGEUSDT').should('exist').click({
      force: true,
    });
    cy.get('.topbar-brand__symbol', { timeout: 15_000 }).should(
      'contain.text',
      'DOGEUSDT',
    );
    cy.window().should((win) => {
      const raw = win.localStorage.getItem(DETAIL_SELECTION_KEY);
      expect(raw, 'detail selection').to.be.a('string');
      const parsed = JSON.parse(raw as string) as {
        symbol?: string;
        marketType?: string;
      };
      expect(parsed.symbol).to.eq('DOGEUSDT');
      expect(String(parsed.marketType).toLowerCase()).to.eq('perpetual');
    });

    cy.contains('.watchlist-row', 'DOGEUSDT')
      .find('button[aria-label="Remove DOGEUSDT from watchlist"]')
      .click({ force: true });
    cy.get(SEL.watchlistRow)
      .filter(':contains("DOGEUSDT")')
      .should('not.exist');
    assertWatchlistFiveAssetsVisible();

    cy.screenshotUi('List', SHOT_ID);
  });
});
