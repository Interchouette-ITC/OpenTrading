// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Candles load matrix: one visit, every toolbar interval, fail-fast.
 */

import {
  assertCandlesSettledPlacement,
  assertDumpGolden,
  CANDLES_TOOLBAR_INTERVALS,
  selectChartInterval,
  selectPriceCandleMode,
  waitLoadSettled,
} from '../../support/chart-dump';

const CHART_LOAD_DEBUG_STORAGE_KEY = 'open-trading.chart-load-debug';

describe('chart / chart-4001 candles load paint seal', () => {
  it('seals Candles paint on every toolbar interval after settle', () => {
    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.setItem(CHART_LOAD_DEBUG_STORAGE_KEY, '1');
      },
    });
    cy.closeDisclaimer();
    selectPriceCandleMode('Candles');

    for (const interval of CANDLES_TOOLBAR_INTERVALS) {
      selectChartInterval(interval.aria);
      waitLoadSettled(interval.loadToken, interval.name);
      cy.window({ timeout: 15_000 }).should((win) => {
        assertCandlesSettledPlacement(win, interval.name);
      });
      if (interval.name === '4h') {
        cy.window().then((win) => {
          assertDumpGolden(win, 'candles-4h-settle', ['candle_paint_seal']);
        });
      }
    }
  });
});
