// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Heikin Ashi load: seals, sharedPeriod, Pattern packing, and Candles↔AH
 * Price logical/time parity both directions.
 */

import {
  asStringList,
  assertDumpGolden,
  assertLoadSettleTiming,
  assertPriceViewportNear,
  assertSettledSharedPeriod,
  countPaneDestroyEvents,
  latestEventPayload,
  readChartLoadDump,
  readPaneSnaps,
  readPriceLiveY,
  readPricePane,
  selectPriceCandleMode,
  waitLoadSettled,
  type ChartPaneSnap,
} from '../../support/chart-dump';

const CHART_LOAD_DEBUG_STORAGE_KEY = 'open-trading.chart-load-debug';
const LOGICAL_SLACK = 0.5;
const TIME_SLACK_SEC = 1;

describe('chart / chart-4002 heikin ashi load paint seal', () => {
  it('keeps Price logical/time parity Candles ↔ AH both ways on 4h', () => {
    let candlesSealedLabels: string[] = [];
    let patternBaseline: ChartPaneSnap | null = null;
    let priceBeforeAh: ChartPaneSnap | null = null;
    let priceBeforeCandles: ChartPaneSnap | null = null;
    const destroysBeforeMode = { count: 0 };

    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.setItem(CHART_LOAD_DEBUG_STORAGE_KEY, '1');
      },
    });
    cy.closeDisclaimer();

    cy.get('[role="radio"][aria-label="4 hours"]').click({ force: true });
    selectPriceCandleMode('Candles');
    waitLoadSettled(':4h:', '4h Candles');

    cy.window({ timeout: 15_000 }).should((win) => {
      assertSettledSharedPeriod(win, '4h Candles', ':4h:');
      assertLoadSettleTiming(win, '4h Candles', ':4h:');
      candlesSealedLabels = latestSettledSealedLabels(win, ':4h:');
      patternBaseline = readPatternPane(win);
      expect(patternBaseline.seriesLength, 'Pattern seriesLength').to.eq(
        patternBaseline.candleCount,
      );
      priceBeforeAh = readPricePane(win);
      assertPriceFinitePlacement(priceBeforeAh, 'Candles');
    });

    cy.window().then((win) => {
      destroysBeforeMode.count = countPaneDestroyEvents(readChartLoadDump(win));
    });

    selectPriceCandleMode('Heikin Ashi');

    cy.window({ timeout: 15_000 }).should((win) => {
      const dump = readChartLoadDump(win);
      expect(dump.failed, dump.failureReason ?? 'ah').to.eq(false);
      expect(
        countPaneDestroyEvents(dump),
        'no pane_destroy on Candles→AH',
      ).to.eq(destroysBeforeMode.count);
      const seal = latestEventPayload(dump, 'ah_paint_seal');
      expect(seal['mode'], 'mode').to.eq('heikinAshi');
      expect(Number(seal['candleCount'] ?? 0), 'candleCount').to.be.greaterThan(
        0,
      );
      expect(Number(seal['seriesLength'] ?? 0), 'seriesLength').to.eq(
        Number(seal['candleCount']),
      );
      expect(
        Number(seal['upCount'] ?? 0) +
          Number(seal['downCount'] ?? 0) +
          Number(seal['flatCount'] ?? 0),
        'direction counts',
      ).to.eq(Number(seal['candleCount']));

      assertSettledSharedPeriod(win, '4h AH');
      expect(latestAhSealedLabels(dump)).to.deep.equal(candlesSealedLabels);

      expect(patternBaseline, 'pattern baseline').to.exist;
      assertPatternUnchanged(patternBaseline!, readPatternPane(win));

      expect(priceBeforeAh, 'price before AH').to.exist;
      const priceAfterAh = readPricePane(win);
      assertPriceViewportNear(
        priceBeforeAh!,
        priceAfterAh,
        { logicalSlack: LOGICAL_SLACK, timeSlackSec: TIME_SLACK_SEC },
        'Candles→AH Price',
      );
      expect(readPriceLiveY(win).span, 'Y span AH').to.be.greaterThan(0);
      priceBeforeCandles = priceAfterAh;
    });

    cy.window().then((win) => {
      assertDumpGolden(win, 'ah-4h-settle', ['ah_paint_seal']);
      destroysBeforeMode.count = countPaneDestroyEvents(readChartLoadDump(win));
    });

    selectPriceCandleMode('Candles');

    cy.window({ timeout: 15_000 }).should((win) => {
      const dump = readChartLoadDump(win);
      expect(dump.failed, dump.failureReason ?? 'candles return').to.eq(false);
      expect(
        countPaneDestroyEvents(dump),
        'no pane_destroy on AH→Candles',
      ).to.eq(destroysBeforeMode.count);
      expect(patternBaseline, 'pattern baseline').to.exist;
      assertPatternUnchanged(patternBaseline!, readPatternPane(win));
      expect(priceBeforeCandles, 'price before Candles').to.exist;
      assertPriceViewportNear(
        priceBeforeCandles!,
        readPricePane(win),
        { logicalSlack: LOGICAL_SLACK, timeSlackSec: TIME_SLACK_SEC },
        'AH→Candles Price',
      );
      expect(readPriceLiveY(win).span, 'Y span Candles').to.be.greaterThan(0);
    });
  });
});

function readPatternPane(win: Window): ChartPaneSnap {
  const pattern = readPaneSnaps(win).find((pane) => pane.paneId === '5::price');
  expect(pattern, '5::price Pattern pane').to.exist;
  return pattern!;
}

function latestSettledSealedLabels(win: Window, loadToken: string): string[] {
  const dump = readChartLoadDump(win);
  const settled = dump.events.filter(
    (event) =>
      event.event === 'load_settled' &&
      typeof event.loadId === 'string' &&
      event.loadId.includes(loadToken),
  );
  expect(settled.length, `load_settled ${loadToken}`).to.be.greaterThan(0);
  const labels = asStringList(
    settled[settled.length - 1]!.payload?.['sealedAxisLabels'],
  );
  expect(labels.length, `${loadToken} sealedAxisLabels`).to.be.greaterThan(0);
  return labels;
}

function latestAhSealedLabels(
  dump: ReturnType<typeof readChartLoadDump>,
): string[] {
  const sealed = dump.events
    .filter((event) => event.event === 'load_settled')
    .map((event) => asStringList(event.payload?.['sealedAxisLabels']))
    .filter((labels) => labels.length > 0);
  expect(sealed.length, 'sealed after AH').to.be.greaterThan(0);
  return sealed[sealed.length - 1]!;
}

function assertPatternUnchanged(
  baseline: ChartPaneSnap,
  other: ChartPaneSnap,
): void {
  expect(other.candleCount, 'Pattern candleCount').to.eq(baseline.candleCount);
  expect(other.seriesLength, 'Pattern seriesLength').to.eq(
    baseline.seriesLength,
  );
  expect(other.logicalRange, 'Pattern logical').to.exist;
  expect(baseline.logicalRange, 'baseline logical').to.exist;
  expect(
    Math.abs(other.logicalRange!.from - baseline.logicalRange!.from),
    'Pattern logical from',
  ).to.be.at.most(LOGICAL_SLACK);
  expect(
    Math.abs(other.logicalRange!.to - baseline.logicalRange!.to),
    'Pattern logical to',
  ).to.be.at.most(LOGICAL_SLACK);
  expect(other.timeRange, 'Pattern time').to.exist;
  expect(baseline.timeRange, 'baseline time').to.exist;
  expect(
    Math.abs(other.timeRange!.from - baseline.timeRange!.from),
    'Pattern time from',
  ).to.be.at.most(TIME_SLACK_SEC);
  expect(
    Math.abs(other.timeRange!.to - baseline.timeRange!.to),
    'Pattern time to',
  ).to.be.at.most(TIME_SLACK_SEC);
}

function assertPriceFinitePlacement(price: ChartPaneSnap, label: string): void {
  expect(price.logicalRange, `${label} price logical`).to.exist;
  expect(
    Number.isFinite(price.logicalRange!.from),
    `${label} logical from finite`,
  ).to.eq(true);
  expect(
    Number.isFinite(price.logicalRange!.to),
    `${label} logical to finite`,
  ).to.eq(true);
  expect(
    price.logicalRange!.to - price.logicalRange!.from,
    `${label} logical span`,
  ).to.be.greaterThan(0);
  expect(price.timeRange, `${label} price time`).to.exist;
  expect(Number(price.timeRange!.from), `${label} time from`).to.be.greaterThan(
    0,
  );
  expect(Number(price.timeRange!.to), `${label} time to`).to.be.greaterThan(
    Number(price.timeRange!.from),
  );
  expect(price.seriesLength, `${label} seriesLength`).to.eq(price.candleCount);
}
