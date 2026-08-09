// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * chart-4015 — Candles / HA mode persists across reload.
 */

import {
  selectChartInterval,
  selectPriceCandleMode,
  waitLoadSettled,
} from '../../support/chart-dump';

const CHART_LOAD_DEBUG_STORAGE_KEY = 'open-trading.chart-load-debug';
const PRICE_CANDLE_MODE_KEY = 'open-trading.center-sections.price-candle-mode';

describe('chart / chart-4015 candle mode persist', () => {
  it('persists Candles mode across reload', () => {
    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.setItem(CHART_LOAD_DEBUG_STORAGE_KEY, '1');
        win.localStorage.removeItem(PRICE_CANDLE_MODE_KEY);
      },
    });
    cy.closeDisclaimer();
    selectChartInterval('4 hours');
    selectPriceCandleMode('Candles');
    waitLoadSettled(':4h:', 'Candles 4h');

    cy.window().should((win) => {
      const modes = JSON.parse(
        win.localStorage.getItem(PRICE_CANDLE_MODE_KEY)!,
      ) as Record<string, string>;
      expect(modes['0']).to.eq('candles');
    });

    cy.reload();
    cy.closeDisclaimer();
    waitLoadSettled(':4h:', 'Candles after reload');
    cy.get(
      '[role="radiogroup"][aria-label="Price candle style"] [role="radio"][aria-label="Candles"][aria-checked="true"]',
    ).should('exist');
    cy.window().should((win) => {
      const modes = JSON.parse(
        win.localStorage.getItem(PRICE_CANDLE_MODE_KEY)!,
      ) as Record<string, string>;
      expect(modes['0']).to.eq('candles');
    });
  });
});
