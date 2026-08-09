// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Pattern reco (`5::price`) stays Candles packing and the same visible
 * period/logical window across Candles → Heikin Ashi on Price.
 */

import {
  readChartLoadDump,
  readOt,
  selectPriceCandleMode,
  waitLoadSettled,
} from '../../support/chart-dump';

const CHART_LOAD_DEBUG_STORAGE_KEY = 'open-trading.chart-load-debug';
const VISIBLE_TIME_SLACK_SEC = 1;
const LOGICAL_SLACK = 0.5;

type VisibleTime = { from: number; to: number };

type PaneSnap = {
  paneId: string;
  candleCount: number;
  seriesLength: number | null;
  logicalRange: { from: number; to: number } | null;
  timeRange: VisibleTime | null;
};

const INTERVALS: { aria: string; name: string; loadToken: string }[] = [
  { aria: '1 minute', name: '1m', loadToken: ':1m:' },
  { aria: '4 hours', name: '4h', loadToken: ':4h:' },
  { aria: '1 day', name: '1d', loadToken: ':1d:' },
];

describe('chart / chart-4009 pattern pane stable across price candle modes', () => {
  for (const interval of INTERVALS) {
    it(`keeps Pattern identical on Candles → AH (${interval.name})`, () => {
      let baseline: PaneSnap | null = null;

      cy.visit('/', {
        onBeforeLoad(win) {
          win.localStorage.setItem(CHART_LOAD_DEBUG_STORAGE_KEY, '1');
        },
      });
      cy.closeDisclaimer();

      cy.get(`[role="radio"][aria-label="${interval.aria}"]`).click({
        force: true,
      });
      waitLoadSettled(interval.loadToken, `${interval.name} interval`);

      selectPriceCandleMode('Candles');
      cy.window({ timeout: 15_000 }).should((win) => {
        const snap = readPatternPane(win);
        assertPatternIsCandlesPacking(snap, `${interval.name} Candles`);
        baseline = snap;
      });

      cy.then(() => {
        expect(baseline, 'baseline Pattern snap').to.exist;
      });

      selectPriceCandleMode('Heikin Ashi');
      waitPatternStable(`${interval.name} after AH`, baseline!);
    });
  }
});

function readPatternPane(win: Window): PaneSnap {
  const panes = JSON.parse(readOt(win).paneSnap()) as PaneSnap[];
  const pattern = panes.find((pane) => pane.paneId === '5::price');
  expect(pattern, '5::price Pattern pane').to.exist;
  return pattern!;
}

function assertPatternIsCandlesPacking(snap: PaneSnap, label: string): void {
  expect(snap.candleCount, `${label}: candleCount`).to.be.greaterThan(0);
  expect(snap.seriesLength, `${label}: seriesLength`).to.eq(snap.candleCount);
  expect(snap.logicalRange, `${label}: logicalRange`).to.exist;
  expect(snap.timeRange, `${label}: timeRange`).to.exist;
  expect(snap.timeRange!.from, `${label}: time from`).to.be.greaterThan(0);
  expect(snap.timeRange!.to, `${label}: time to`).to.be.greaterThan(
    snap.timeRange!.from,
  );
}

function assertPatternSnapsEqual(
  baseline: PaneSnap,
  other: PaneSnap,
  label: string,
): void {
  assertPatternIsCandlesPacking(other, label);

  expect(other.candleCount, `${label}: candleCount`).to.eq(
    baseline.candleCount,
  );
  expect(other.seriesLength, `${label}: seriesLength`).to.eq(
    baseline.seriesLength,
  );

  expect(
    Math.abs(other.logicalRange!.from - baseline.logicalRange!.from),
    `${label}: logical from ${other.logicalRange!.from} vs ${baseline.logicalRange!.from}`,
  ).to.be.at.most(LOGICAL_SLACK);
  expect(
    Math.abs(other.logicalRange!.to - baseline.logicalRange!.to),
    `${label}: logical to ${other.logicalRange!.to} vs ${baseline.logicalRange!.to}`,
  ).to.be.at.most(LOGICAL_SLACK);

  expect(
    Math.abs(other.timeRange!.from - baseline.timeRange!.from),
    `${label}: time from ${other.timeRange!.from} vs ${baseline.timeRange!.from}`,
  ).to.be.at.most(VISIBLE_TIME_SLACK_SEC);
  expect(
    Math.abs(other.timeRange!.to - baseline.timeRange!.to),
    `${label}: time to ${other.timeRange!.to} vs ${baseline.timeRange!.to}`,
  ).to.be.at.most(VISIBLE_TIME_SLACK_SEC);
}

function waitPatternStable(label: string, baseline?: PaneSnap): void {
  cy.window({ timeout: 15_000 }).should((win) => {
    const dump = readChartLoadDump(win);
    expect(dump.failed, dump.failureReason ?? `${label} failed`).to.eq(false);
    const snap = readPatternPane(win);
    if (baseline) {
      assertPatternSnapsEqual(baseline, snap, label);
    } else {
      assertPatternIsCandlesPacking(snap, label);
    }
  });
}
