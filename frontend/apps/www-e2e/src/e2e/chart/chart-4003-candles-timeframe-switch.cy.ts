// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Candles timeframe switch: 4h → 1d settle, seal, live-edge carry.
 */

import {
  assertCandlesSettledPlacement,
  assertLoadSettleTiming,
  countPaneDestroyEvents,
  isPricePaneNearLiveEdge,
  readChartLoadDump,
  readPricePane,
  selectChartInterval,
  selectPriceCandleMode,
  waitLoadSettled,
} from '../../support/chart-dump';

const CHART_LOAD_DEBUG_STORAGE_KEY = 'open-trading.chart-load-debug';
const CHART_RIGHT_OFFSET_BARS = 10;

describe('chart / chart-4003 candles timeframe switch', () => {
  it('settles 4h → 1d with seal, placement, and live-edge carry', () => {
    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.setItem(CHART_LOAD_DEBUG_STORAGE_KEY, '1');
      },
    });
    cy.closeDisclaimer();

    selectChartInterval('4 hours');
    waitLoadSettled(':4h:', '4h');

    cy.window({ timeout: 15_000 }).should((win) => {
      assertLoadSettleTiming(win, '4h after settle', ':4h:');
      const price = readPricePane(win);
      expect(
        isPricePaneNearLiveEdge(price, CHART_RIGHT_OFFSET_BARS),
        `4h live edge after settle (to=${price.logicalRange?.to}, expected=${price.candleCount - 1 + CHART_RIGHT_OFFSET_BARS})`,
      ).to.eq(true);
    });

    selectPriceCandleMode('Candles');

    cy.window({ timeout: 15_000 }).should((win) => {
      assertCandlesSettledPlacement(win, '4h before switch');
      const price = readPricePane(win);
      expect(
        isPricePaneNearLiveEdge(price, CHART_RIGHT_OFFSET_BARS),
        `4h at live edge before switch (to=${price.logicalRange?.to}, expected=${price.candleCount - 1 + CHART_RIGHT_OFFSET_BARS})`,
      ).to.eq(true);
    });

    selectChartInterval('1 day');
    waitLoadSettled(':1d:', '1d after switch');

    cy.window({ timeout: 15_000 }).should((win) => {
      assertCandlesSettledPlacement(win, '1d after switch');
      assertLoadSettleTiming(win, '1d after switch', ':1d:');
      const price = readPricePane(win);
      expect(
        isPricePaneNearLiveEdge(price, CHART_RIGHT_OFFSET_BARS),
        '1d still near live edge after carry',
      ).to.eq(true);
      const dump = readChartLoadDump(win);
      expect(
        countPaneDestroyEvents(dump, dump.loadId),
        'no pane_destroy on interval-only switch',
      ).to.eq(0);
    });
  });
});
