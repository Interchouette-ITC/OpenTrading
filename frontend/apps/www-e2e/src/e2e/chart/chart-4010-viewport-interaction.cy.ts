// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Viewport: pan / zoom / autofit + pane parity on 4h.
 * Zoom: realMouseWheel. Autofit: right-click menu.
 * Pan: __ot.pan (gesture/CDP pan does not move LWC under Electron).
 */

import {
  latestEventPayload,
  readChartLoadDump,
  readOt,
  readPaneSnaps,
  readPricePane,
  selectPriceCandleMode,
  waitLoadSettled,
  type ChartPaneSnap,
} from '../../support/chart-dump';

const CHART_LOAD_DEBUG_STORAGE_KEY = 'open-trading.chart-load-debug';
const LOGICAL_SLACK = 0.5;
const TIME_SLACK_SEC = 1;
const PAN_LOGICAL_MIN_DELTA = 0.5;

describe('chart / chart-4010 viewport interaction probes', () => {
  it('logs pan, zoom, autofit and keeps panes aligned on 4h', () => {
    let logicalFromBeforePan = 0;
    let logicalSpanBeforeZoom = 0;

    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.setItem(CHART_LOAD_DEBUG_STORAGE_KEY, '1');
      },
    });
    cy.closeDisclaimer();

    cy.get('[role="radio"][aria-label="4 hours"]').click({ force: true });
    waitLoadSettled(':4h:', '4h', 25_000);
    selectPriceCandleMode('Candles');

    cy.window({ timeout: 15_000 }).should((win) => {
      const dump = readChartLoadDump(win);
      expect(dump.failed, dump.failureReason ?? 'pre-viewport').to.eq(false);
      expect(
        dump.events.some((event) => event.event === 'candle_paint_seal'),
        'candle_paint_seal before interaction',
      ).to.eq(true);
      const price = readPricePane(win);
      expect(price.logicalRange, 'pre-pan logical').to.exist;
      logicalFromBeforePan = price.logicalRange!.from;
    });

    // Pan: API probe — DOM/CDP drag does not change LWC logical range in Electron.
    cy.window().then((win) => {
      expect(readOt(win).pan(-8), 'pan applied').to.eq(true);
    });

    cy.window({ timeout: 10_000 }).should((win) => {
      const dump = readChartLoadDump(win);
      const payload = latestEventPayload(dump, 'viewport_interaction');
      expect(payload['trigger'], 'pan trigger').to.eq('pan');
      const { price, pattern } = priceAndPattern(win);
      expect(price.logicalRange, 'post-pan logical').to.exist;
      expect(
        Math.abs(price.logicalRange!.from - logicalFromBeforePan),
        `pan logical from delta (${logicalFromBeforePan} → ${price.logicalRange!.from})`,
      ).to.be.greaterThan(PAN_LOGICAL_MIN_DELTA);
      assertLogicalParity(price, pattern, 'after pan');
      assertSharedPeriodAcrossPanes(win, 'after pan');
    });

    cy.window().then((win) => {
      const price = readPricePane(win);
      expect(price.logicalRange, 'pre-zoom logical').to.exist;
      logicalSpanBeforeZoom = price.logicalRange!.to - price.logicalRange!.from;
      expect(logicalSpanBeforeZoom, 'pre-zoom span').to.be.greaterThan(0);
    });

    cy.get('app-price-chart')
      .first()
      .then(($host) => {
        cy.wrap(priceChartPointerTarget($host))
          .should('be.visible')
          .realHover({ position: 'center' })
          .realMouseWheel({ deltaY: -300 })
          .realMouseWheel({ deltaY: -300 })
          .realMouseWheel({ deltaY: -300 })
          .realMouseWheel({ deltaY: -300 })
          .realMouseWheel({ deltaY: -300 });
      });

    cy.window().then((win) => {
      readOt(win).logViewportInteraction('zoom');
    });

    cy.window({ timeout: 10_000 }).should((win) => {
      const dump = readChartLoadDump(win);
      const zooms = dump.events.filter(
        (event) =>
          event.event === 'viewport_interaction' &&
          event.payload?.['trigger'] === 'zoom',
      );
      expect(zooms.length, 'zoom interaction').to.be.greaterThan(0);
      const price = readPricePane(win);
      expect(price.logicalRange, 'post-zoom logical').to.exist;
      const spanAfter = price.logicalRange!.to - price.logicalRange!.from;
      expect(
        Math.abs(spanAfter - logicalSpanBeforeZoom),
        `realMouseWheel logical span delta (${logicalSpanBeforeZoom} → ${spanAfter})`,
      ).to.be.greaterThan(0.25);
      const { pattern } = priceAndPattern(win);
      assertLogicalParity(price, pattern, 'after zoom');
    });

    // Autofit menu only opens on Y-axis zone (right edge of Price chart).
    cy.get('app-price-chart')
      .first()
      .find('.price-chart__container')
      .should('be.visible')
      .then(($el) => {
        const width = $el[0]!.getBoundingClientRect().width;
        cy.wrap($el).rightclick(width - 10, 40, { force: true });
      });
    cy.contains('[role="menuitem"]', 'Auto (fit data to screen)', {
      timeout: 5_000,
    })
      .should('be.visible')
      .click({ force: true });

    cy.window({ timeout: 10_000 }).should((win) => {
      const dump = readChartLoadDump(win);
      const autofits = dump.events.filter(
        (event) =>
          event.event === 'viewport_interaction' &&
          event.payload?.['trigger'] === 'autofit',
      );
      expect(autofits.length, 'autofit interaction').to.be.greaterThan(0);
      const live = readOt(win).priceY();
      expect(live, 'live Y after autofit').to.not.eq(null);
      expect(live!.span, 'Y span after autofit').to.be.greaterThan(0);
    });
  });
});

function priceChartPointerTarget(
  $host: JQuery<HTMLElement>,
): JQuery<HTMLElement> {
  const canvas = $host.find('canvas');
  if (canvas.length) {
    return canvas.first();
  }
  return $host.find('[role="img"][aria-label^="Price chart"]').first();
}

function priceAndPattern(win: Window): {
  price: ChartPaneSnap;
  pattern: ChartPaneSnap;
} {
  const panes = readPaneSnaps(win);
  const price = panes.find((pane) => pane.paneId === '0::price');
  const pattern = panes.find((pane) => pane.paneId === '5::price');
  expect(price, 'price pane').to.exist;
  expect(pattern, 'pattern pane').to.exist;
  return { price: price!, pattern: pattern! };
}

function assertLogicalParity(
  price: ChartPaneSnap,
  pattern: ChartPaneSnap,
  label: string,
): void {
  expect(price.logicalRange, `${label} price logical`).to.exist;
  expect(pattern.logicalRange, `${label} pattern logical`).to.exist;
  expect(
    Math.abs(price.logicalRange!.from - pattern.logicalRange!.from),
    `${label} logical from parity`,
  ).to.be.at.most(LOGICAL_SLACK);
  expect(
    Math.abs(price.logicalRange!.to - pattern.logicalRange!.to),
    `${label} logical to parity`,
  ).to.be.at.most(LOGICAL_SLACK);
}

function assertSharedPeriodAcrossPanes(win: Window, label: string): void {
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
