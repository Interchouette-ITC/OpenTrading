// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Cross matrix: pan × mode × TF (multi-hop live-edge, pan carry, mode×TF).
 */

import {
  assertCandlesSettledPlacement,
  assertLiveEdgeOrHistoricalCarry,
  assertLoadSettleTiming,
  assertPolicyYAcrossPanes,
  assertPriceViewportNear,
  assertSettledSharedPeriod,
  assertViewportCarryDumpEvent,
  CHART_RIGHT_OFFSET_BARS,
  countPaneDestroyEvents,
  isPricePaneNearLiveEdge,
  latestEventPayload,
  readChartLoadDump,
  readOt,
  readPaneSnaps,
  readPaneYByToken,
  readPriceLiveY,
  readPricePane,
  selectChartInterval,
  selectPriceCandleMode,
  waitLoadSettled,
  type ChartPaneSnap,
} from '../../support/chart-dump';

const CHART_LOAD_DEBUG_STORAGE_KEY = 'open-trading.chart-load-debug';
const LOGICAL_SLACK = 0.5;
const TIME_SLACK_SEC = 1;
const DAY_TIME_SLACK_SEC = 86_400;
const PAN_LOGICAL_MIN_DELTA = 0.5;
const LIVE_EDGE_HOPS: readonly {
  aria: string;
  loadToken: string;
  label: string;
}[] = [
  { aria: '15 minutes', loadToken: ':15m:', label: '15m' },
  { aria: '1 day', loadToken: ':1d:', label: '1d' },
  { aria: '1 hour', loadToken: ':1h:', label: '1h' },
];

describe('chart / chart-4006 switch matrix pan × mode × TF', () => {
  it('keeps live-edge RIGHT_OFFSET across multi-hop TF then pan aligns panes', () => {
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
      assertLiveEdgeSettle(win, '4h start', ':4h:');
      assertPolicyYAcrossPanes(win, '4h start policy', { includeMacd: true });
      destroysBefore.count = countPaneDestroyEvents(readChartLoadDump(win));
    });

    for (const hop of LIVE_EDGE_HOPS) {
      selectChartInterval(hop.aria);
      waitLoadSettled(hop.loadToken, `${hop.label} hop`);
      cy.window({ timeout: 15_000 }).should((win) => {
        assertLiveEdgeSettle(win, `${hop.label} hop`, hop.loadToken);
        assertPolicyYAcrossPanes(win, `${hop.label} policy`, {
          includeMacd: true,
        });
        const dump = readChartLoadDump(win);
        assertViewportCarryDumpEvent(dump, 'live_edge', `${hop.label} hop`);
        expect(
          countPaneDestroyEvents(dump),
          `no pane_destroy on ${hop.label}`,
        ).to.eq(destroysBefore.count);
      });
    }

    let logicalFromBeforePan = 0;
    let priceYBeforePan = { from: 0, to: 0, span: 0 };
    let volumeYBeforePan = { from: 0, to: 0, span: 0 };
    cy.window().then((win) => {
      logicalFromBeforePan = readPricePane(win).logicalRange!.from;
      priceYBeforePan = readPriceLiveY(win);
      volumeYBeforePan = readPaneYByToken(win, '::volume');
      expect(readOt(win).pan(-8), 'TF-then-pan').to.eq(true);
    });

    cy.window({ timeout: 10_000 }).should((win) => {
      const price = readPricePane(win);
      expect(price.logicalRange, 'post-pan logical').to.exist;
      expect(
        Math.abs(price.logicalRange!.from - logicalFromBeforePan),
        'pan logical from delta',
      ).to.be.greaterThan(PAN_LOGICAL_MIN_DELTA);
      assertPaneLogicalParity(win, 'after TF-then-pan');
      assertSharedTimeAcrossPanes(win, 'after TF-then-pan');
      const priceY = readPriceLiveY(win);
      const volumeY = readPaneYByToken(win, '::volume');
      expect(priceY.span, 'no Price autofit on pan').to.be.closeTo(
        priceYBeforePan.span,
        Math.abs(priceYBeforePan.span) * 0.05 + 1e-9,
      );
      expect(
        (priceY.from + priceY.to) / 2,
        'Price Y mid stable on pan',
      ).to.be.closeTo(
        (priceYBeforePan.from + priceYBeforePan.to) / 2,
        Math.abs(priceYBeforePan.from + priceYBeforePan.to) * 0.01 + 1e-6,
      );
      expect(volumeY.span, 'no Volume autofit on pan').to.be.closeTo(
        volumeYBeforePan.span,
        Math.abs(volumeYBeforePan.span) * 0.05 + 1e-9,
      );
    });
  });

  it('carries pan across TF and keeps mode×pan viewport continuous on 4h', () => {
    let beforePanTf: ChartPaneSnap | null = null;
    let beforePanMode: ChartPaneSnap | null = null;
    let beforeModePan: ChartPaneSnap | null = null;
    const destroysBefore = { count: 0 };

    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.setItem(CHART_LOAD_DEBUG_STORAGE_KEY, '1');
      },
    });
    cy.closeDisclaimer();

    selectChartInterval('4 hours');
    selectPriceCandleMode('Candles');
    waitLoadSettled(':4h:', '4h Candles pan-TF');

    cy.window({ timeout: 15_000 }).should((win) => {
      assertCandlesSettledPlacement(win, '4h before pan-TF');
      expect(
        isPricePaneNearLiveEdge(readPricePane(win), CHART_RIGHT_OFFSET_BARS),
        '4h live edge before pan-TF',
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
      beforePanTf = price;
      destroysBefore.count = countPaneDestroyEvents(readChartLoadDump(win));
    });

    selectChartInterval('1 day');
    waitLoadSettled(':1d:', '1d pan carry');

    cy.window({ timeout: 15_000 }).should((win) => {
      expect(beforePanTf?.timeRange, 'pre-TF time').to.exist;
      assertCandlesSettledPlacement(win, '1d after pan-TF');
      assertLoadSettleTiming(win, '1d after pan-TF', ':1d:');
      assertSettledSharedPeriod(win, '1d after pan-TF', ':1d:');
      assertLiveEdgeOrHistoricalCarry(
        readPricePane(win),
        {
          expectLiveEdge: false,
          timeSlackSec: DAY_TIME_SLACK_SEC,
          beforeTime: {
            from: Number(beforePanTf!.timeRange!.from),
            to: Number(beforePanTf!.timeRange!.to),
          },
        },
        'pan-then-TF',
      );
      const dump = readChartLoadDump(win);
      assertViewportCarryDumpEvent(dump, 'time', 'pan-then-TF');
      expect(countPaneDestroyEvents(dump), 'no destroy pan-TF').to.eq(
        destroysBefore.count,
      );
    });

    // 1d→4h keeps historical carry (still off live edge) — pan-then-mode from there.
    selectChartInterval('4 hours');
    waitLoadSettled(':4h:', '4h after pan-TF for pan-mode');

    cy.window({ timeout: 15_000 }).should((win) => {
      assertCandlesSettledPlacement(win, '4h before pan-mode');
      beforePanMode = readPricePane(win);
      expect(
        isPricePaneNearLiveEdge(beforePanMode, CHART_RIGHT_OFFSET_BARS),
        'still off live edge before AH',
      ).to.eq(false);
      destroysBefore.count = countPaneDestroyEvents(readChartLoadDump(win));
    });

    selectPriceCandleMode('Heikin Ashi');

    cy.window({ timeout: 15_000 }).should((win) => {
      expect(beforePanMode, 'price before pan→AH').to.exist;
      const dump = readChartLoadDump(win);
      expect(dump.failed, dump.failureReason ?? 'pan→AH').to.eq(false);
      expect(
        latestEventPayload(dump, 'ah_paint_seal')['mode'],
        'AH seal',
      ).to.eq('heikinAshi');
      assertPriceViewportNear(
        beforePanMode!,
        readPricePane(win),
        { logicalSlack: LOGICAL_SLACK, timeSlackSec: TIME_SLACK_SEC },
        'pan-then-mode',
      );
      expect(countPaneDestroyEvents(dump), 'no destroy pan→AH').to.eq(
        destroysBefore.count,
      );
      assertSharedTimeAcrossPanes(win, 'after pan→AH');
    });

    selectPriceCandleMode('Candles');

    cy.window({ timeout: 15_000 }).should((win) => {
      assertCandlesSettledPlacement(win, '4h before mode-then-pan');
      beforeModePan = readPricePane(win);
    });

    let logicalFromBeforeModePan = 0;
    cy.window().then((win) => {
      logicalFromBeforeModePan = beforeModePan!.logicalRange!.from;
      expect(readOt(win).pan(-8), 'mode-then-pan').to.eq(true);
    });

    cy.window({ timeout: 10_000 }).should((win) => {
      const price = readPricePane(win);
      expect(
        Math.abs(price.logicalRange!.from - logicalFromBeforeModePan),
        'mode-then-pan logical delta',
      ).to.be.greaterThan(PAN_LOGICAL_MIN_DELTA);
      assertPaneLogicalParity(win, 'after mode-then-pan');
      assertSharedTimeAcrossPanes(win, 'after mode-then-pan');
    });
  });

  it('keeps Price continuous across Candles→AH→1d→Candles', () => {
    let priceBeforeAh: ChartPaneSnap | null = null;
    let priceBeforeTf: ChartPaneSnap | null = null;
    let priceBeforeCandles: ChartPaneSnap | null = null;
    const destroysBefore = { count: 0 };

    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.setItem(CHART_LOAD_DEBUG_STORAGE_KEY, '1');
      },
    });
    cy.closeDisclaimer();

    selectChartInterval('4 hours');
    selectPriceCandleMode('Candles');
    waitLoadSettled(':4h:', '4h Candles mode×TF');

    cy.window({ timeout: 15_000 }).should((win) => {
      assertCandlesSettledPlacement(win, '4h Candles mode×TF');
      assertLiveEdgeOrHistoricalCarry(
        readPricePane(win),
        { expectLiveEdge: true },
        '4h Candles live edge',
      );
      priceBeforeAh = readPricePane(win);
      destroysBefore.count = countPaneDestroyEvents(readChartLoadDump(win));
    });

    selectPriceCandleMode('Heikin Ashi');

    cy.window({ timeout: 15_000 }).should((win) => {
      expect(priceBeforeAh, 'price before AH').to.exist;
      const dump = readChartLoadDump(win);
      expect(dump.failed, dump.failureReason ?? 'AH').to.eq(false);
      expect(
        latestEventPayload(dump, 'ah_paint_seal')['mode'],
        'AH seal',
      ).to.eq('heikinAshi');
      assertPriceViewportNear(
        priceBeforeAh!,
        readPricePane(win),
        { logicalSlack: LOGICAL_SLACK, timeSlackSec: TIME_SLACK_SEC },
        'Candles→AH',
      );
      assertSettledSharedPeriod(win, 'AH after Candles');
      assertPolicyYAcrossPanes(win, 'AH policy', { includeMacd: true });
      expect(countPaneDestroyEvents(dump), 'no destroy Candles→AH').to.eq(
        destroysBefore.count,
      );
      priceBeforeTf = readPricePane(win);
      destroysBefore.count = countPaneDestroyEvents(dump);
    });

    selectChartInterval('1 day');
    waitLoadSettled(':1d:', '1d after AH');

    cy.window({ timeout: 15_000 }).should((win) => {
      expect(priceBeforeTf, 'price before 1d').to.exist;
      assertLoadSettleTiming(win, '1d after AH', ':1d:');
      assertSettledSharedPeriod(win, '1d after AH', ':1d:');
      assertPolicyYAcrossPanes(win, '1d after AH policy', {
        includeMacd: true,
      });
      assertLiveEdgeOrHistoricalCarry(
        readPricePane(win),
        { expectLiveEdge: true },
        'AH→1d live edge',
      );
      const dump = readChartLoadDump(win);
      assertViewportCarryDumpEvent(dump, 'live_edge', 'AH→1d');
      expect(countPaneDestroyEvents(dump), 'no destroy AH→1d').to.eq(
        destroysBefore.count,
      );
      expect(
        latestEventPayload(dump, 'ah_paint_seal')['mode'],
        'AH on 1d',
      ).to.eq('heikinAshi');
      priceBeforeCandles = readPricePane(win);
      destroysBefore.count = countPaneDestroyEvents(dump);
    });

    selectPriceCandleMode('Candles');

    cy.window({ timeout: 15_000 }).should((win) => {
      expect(priceBeforeCandles, 'price before Candles').to.exist;
      const dump = readChartLoadDump(win);
      expect(dump.failed, dump.failureReason ?? '1d Candles').to.eq(false);
      assertPriceViewportNear(
        priceBeforeCandles!,
        readPricePane(win),
        { logicalSlack: LOGICAL_SLACK, timeSlackSec: TIME_SLACK_SEC },
        'AH→Candles on 1d',
      );
      assertCandlesSettledPlacement(win, '1d Candles after mode×TF');
      assertLiveEdgeOrHistoricalCarry(
        readPricePane(win),
        { expectLiveEdge: true },
        '1d Candles live edge',
      );
      expect(countPaneDestroyEvents(dump), 'no destroy AH→Candles').to.eq(
        destroysBefore.count,
      );
    });
  });
});

function assertLiveEdgeSettle(
  win: Window,
  label: string,
  loadToken: string,
): void {
  assertCandlesSettledPlacement(win, label);
  assertLoadSettleTiming(win, label, loadToken);
  assertSettledSharedPeriod(win, label, loadToken);
  assertLiveEdgeOrHistoricalCarry(
    readPricePane(win),
    { expectLiveEdge: true },
    label,
  );
}

function assertPaneLogicalParity(win: Window, label: string): void {
  const panes = readPaneSnaps(win);
  const price = panes.find((pane) => pane.paneId === '0::price');
  const pattern = panes.find((pane) => pane.paneId === '5::price');
  expect(price?.logicalRange, `${label} price logical`).to.exist;
  expect(pattern?.logicalRange, `${label} pattern logical`).to.exist;
  expect(
    Math.abs(price!.logicalRange!.from - pattern!.logicalRange!.from),
    `${label} logical from parity`,
  ).to.be.at.most(LOGICAL_SLACK);
  expect(
    Math.abs(price!.logicalRange!.to - pattern!.logicalRange!.to),
    `${label} logical to parity`,
  ).to.be.at.most(LOGICAL_SLACK);
}

function assertSharedTimeAcrossPanes(win: Window, label: string): void {
  const panes = readPaneSnaps(win).filter((pane) => pane.timeRange != null);
  expect(panes.length, `${label} panes with timeRange`).to.be.greaterThan(1);
  const baseline = panes[0]!.timeRange!;
  for (const pane of panes) {
    expect(
      Math.abs(Number(pane.timeRange!.from) - Number(baseline.from)),
      `${label} ${pane.paneId} time from`,
    ).to.be.at.most(TIME_SLACK_SEC);
    expect(
      Math.abs(Number(pane.timeRange!.to) - Number(baseline.to)),
      `${label} ${pane.paneId} time to`,
    ).to.be.at.most(TIME_SLACK_SEC);
  }
}
