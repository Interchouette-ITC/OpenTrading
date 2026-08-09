// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Historical pan survives TF switch (carry must not live-edge snap on settle).
 */

import {
  assertCandlesSettledPlacement,
  assertLiveEdgeOrHistoricalCarry,
  assertLoadSettleTiming,
  assertSettledSharedPeriod,
  assertViewportCarryDumpEvent,
  CHART_RIGHT_OFFSET_BARS,
  countPaneDestroyEvents,
  isPricePaneNearLiveEdge,
  readChartLoadDump,
  readOt,
  readPricePane,
  selectChartInterval,
  selectPriceCandleMode,
  waitLoadSettled,
  type ChartPaneSnap,
} from '../../support/chart-dump';

const CHART_LOAD_DEBUG_STORAGE_KEY = 'open-trading.chart-load-debug';

describe('chart / chart-4004 candles pan carry across timeframe', () => {
  it('keeps historical time after pan then 4h → 1d', () => {
    let beforeSwitch: ChartPaneSnap | null = null;
    const destroysBefore = { count: 0 };

    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.setItem(CHART_LOAD_DEBUG_STORAGE_KEY, '1');
      },
    });
    cy.closeDisclaimer();

    selectChartInterval('4 hours');
    selectPriceCandleMode('Candles');
    waitLoadSettled(':4h:', '4h Candles');

    cy.window({ timeout: 15_000 }).should((win) => {
      assertCandlesSettledPlacement(win, '4h before pan');
      expect(
        isPricePaneNearLiveEdge(readPricePane(win), CHART_RIGHT_OFFSET_BARS),
        '4h at live edge before pan',
      ).to.eq(true);
    });

    cy.window().then((win) => {
      expect(readOt(win).pan(-40), 'pan off live edge').to.eq(true);
    });

    cy.window({ timeout: 10_000 }).should((win) => {
      const price = readPricePane(win);
      expect(
        isPricePaneNearLiveEdge(price, CHART_RIGHT_OFFSET_BARS),
        'off live edge after pan',
      ).to.eq(false);
      expect(price.timeRange, 'timeRange after pan').to.exist;
      beforeSwitch = price;
    });

    cy.window().then((win) => {
      destroysBefore.count = countPaneDestroyEvents(readChartLoadDump(win));
    });

    selectChartInterval('1 day');
    waitLoadSettled(':1d:', '1d after pan carry');

    cy.window({ timeout: 15_000 }).should((win) => {
      expect(beforeSwitch?.timeRange, 'captured pre-switch time').to.exist;
      assertCandlesSettledPlacement(win, '1d after pan carry');
      assertLoadSettleTiming(win, '1d after pan carry', ':1d:');
      assertSettledSharedPeriod(win, '1d after pan carry', ':1d:');

      const price = readPricePane(win);
      assertLiveEdgeOrHistoricalCarry(
        price,
        {
          expectLiveEdge: false,
          // 1d bars snap UTC bounds; one destination bar, not live-edge wipe.
          timeSlackSec: 86_400,
          beforeTime: {
            from: Number(beforeSwitch!.timeRange!.from),
            to: Number(beforeSwitch!.timeRange!.to),
          },
        },
        '1d historical carry',
      );

      const dump = readChartLoadDump(win);
      assertViewportCarryDumpEvent(dump, 'time', '1d after pan');
      expect(
        countPaneDestroyEvents(dump),
        'no pane_destroy on interval-only switch',
      ).to.eq(destroysBefore.count);
    });
  });
});
