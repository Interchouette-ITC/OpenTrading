// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Price Candles / Heikin Ashi must share exact sealed calendar axis texts.
 */

import {
  asStringList,
  readChartLoadDump,
  type ChartLoadDump,
} from '../../support/chart-dump';

const CHART_LOAD_DEBUG_STORAGE_KEY = 'open-trading.chart-load-debug';
const CLOCK_TIME_LABEL = /^\d{1,2}:\d{2}(:\d{2})?$/;

const INTERVALS: { aria: string; name: string; loadToken: string }[] = [
  { aria: '1 minute', name: '1m', loadToken: ':1m:' },
  { aria: '4 hours', name: '4h', loadToken: ':4h:' },
  { aria: '1 day', name: '1d', loadToken: ':1d:' },
];

describe('chart / chart-4008 price mode axis label parity', () => {
  for (const interval of INTERVALS) {
    it(`Candles / AH share axis dates on ${interval.name}`, () => {
      cy.visit('/', {
        onBeforeLoad(win) {
          win.localStorage.setItem(CHART_LOAD_DEBUG_STORAGE_KEY, '1');
        },
      });
      cy.closeDisclaimer();

      cy.get(`[role="radio"][aria-label="${interval.aria}"]`).click({
        force: true,
      });

      cy.window({ timeout: 45_000 }).should((win) => {
        const dump = readChartLoadDump(win);
        expect(dump.failed, dump.failureReason ?? 'candles load').to.eq(false);
        expect(
          dump.events.some(
            (event) =>
              event.event === 'load_settled' &&
              typeof event.loadId === 'string' &&
              event.loadId.includes(interval.loadToken) &&
              asStringList(event.payload?.['sealedAxisLabels']).length > 0,
          ),
          `${interval.name}: candles sealedAxisLabels`,
        ).to.eq(true);
      });

      cy.window().then((win) => {
        const candleLabels = latestSettledSealedLabels(
          readChartLoadDump(win),
          interval.loadToken,
        );
        assertCalendarLabels(candleLabels, interval.name, 'candles');

        cy.get('[role="radio"][aria-label="Heikin Ashi"]').click({
          force: true,
        });
        cy.get(
          '[role="radio"][aria-label="Heikin Ashi"][aria-checked="true"]',
          { timeout: 10_000 },
        );

        cy.window({ timeout: 15_000 }).should((ahWin) => {
          const ahDump = readChartLoadDump(ahWin);
          const shared = ahDump.events
            .filter((event) => event.event === 'load_settled')
            .map((event) => asStringList(event.payload?.['sealedAxisLabels']))
            .filter((labels) => labels.length > 0);
          expect(
            shared.length,
            `${interval.name}: sealed after AH`,
          ).to.be.greaterThan(0);
          const ahLabels = shared[shared.length - 1]!;
          assertCalendarLabels(ahLabels, interval.name, 'heikin ashi');
          expect(ahLabels).to.deep.equal(candleLabels);
        });
      });
    });
  }
});

function latestSettledSealedLabels(
  dump: ChartLoadDump,
  loadToken: string,
): string[] {
  const events = dump.events.filter(
    (event) =>
      event.event === 'load_settled' &&
      typeof event.loadId === 'string' &&
      event.loadId.includes(loadToken),
  );
  expect(events.length, `load_settled ${loadToken}`).to.be.greaterThan(0);
  const labels = asStringList(
    events[events.length - 1]!.payload?.['sealedAxisLabels'],
  );
  expect(labels.length, `${loadToken} sealedAxisLabels`).to.be.greaterThan(0);
  return labels;
}

function assertCalendarLabels(
  labels: string[],
  intervalName: string,
  kind: string,
): void {
  expect(labels.length, `${intervalName}: ${kind} non-empty`).to.be.greaterThan(
    0,
  );
  if (intervalName !== '1m') {
    for (const label of labels) {
      expect(
        CLOCK_TIME_LABEL.test(label),
        `${intervalName}: ${kind} not clock (${label})`,
      ).to.eq(false);
    }
  }
  for (let i = 1; i < labels.length; i++) {
    expect(
      labels[i],
      `${intervalName}: ${kind} consecutive duplicate at ${i} (${JSON.stringify(labels)})`,
    ).to.not.eq(labels[i - 1]);
  }
}
