// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Price Y lock: menu lock, zoom rescale, pan-stable mid/ratio, TF reload.
 */

import {
  assertAutofitYCoversVisible,
  assertCandlesSettledPlacement,
  readOt,
  readPriceLiveY,
  readPriceLock,
  readPricePane,
  selectChartInterval,
  selectPriceCandleMode,
  waitLoadSettled,
} from '../../support/chart-dump';

const CHART_LOAD_DEBUG_STORAGE_KEY = 'open-trading.chart-load-debug';
const RATIO_REL_SLACK = 0.08;
const MID_REL_SLACK = 0.02;
const Y_SPAN_MIN_DELTA = 1e-6;

describe('chart / chart-4007 price scale lock across zoom pan TF', () => {
  it('locks via menu; zoom rescales Y; pan keeps mid/ratio; TF reloads key', () => {
    let lockedRatio = 0;
    let midBeforePan = 0;
    let ySpanBeforeZoom = 0;
    let logicalSpanBeforeZoom = 0;

    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.setItem(CHART_LOAD_DEBUG_STORAGE_KEY, '1');
      },
    });
    cy.closeDisclaimer();

    selectChartInterval('4 hours');
    selectPriceCandleMode('Candles');
    waitLoadSettled(':4h:', '4h Candles lock');

    cy.window({ timeout: 15_000 }).should((win) => {
      assertCandlesSettledPlacement(win, '4h before lock');
      expect(readPriceLock(win).locked, 'unlocked before menu').to.eq(false);
    });

    openPriceYAxisMenu();
    cy.contains('[role="menuitem"]', 'Lock price / bar ratio', {
      timeout: 5_000,
    })
      .should('be.visible')
      .click({ force: true });

    cy.window({ timeout: 10_000 }).should((win) => {
      const lock = readPriceLock(win);
      expect(lock.locked, 'locked via menu').to.eq(true);
      expect(Number(lock.priceRangePerBar), 'lock ratio > 0').to.be.greaterThan(
        0,
      );
      lockedRatio = Number(lock.priceRangePerBar);
      const y = readPriceLiveY(win);
      ySpanBeforeZoom = y.span;
      expect(ySpanBeforeZoom, 'Y span before zoom').to.be.greaterThan(0);
      const price = readPricePane(win);
      expect(price.logicalRange, 'logical before zoom').to.exist;
      logicalSpanBeforeZoom = price.logicalRange!.to - price.logicalRange!.from;
      expect(
        logicalSpanBeforeZoom,
        'logical span before zoom',
      ).to.be.greaterThan(0);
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

    cy.window({ timeout: 10_000 }).should((win) => {
      const lock = readPriceLock(win);
      expect(lock.locked, 'still locked after zoom').to.eq(true);
      expect(
        Number(lock.priceRangePerBar),
        'ratio stable after zoom',
      ).to.be.closeTo(lockedRatio, lockedRatio * RATIO_REL_SLACK + 1e-9);
      const price = readPricePane(win);
      expect(price.logicalRange, 'logical after zoom').to.exist;
      const logicalSpan = price.logicalRange!.to - price.logicalRange!.from;
      expect(
        Math.abs(logicalSpan - logicalSpanBeforeZoom),
        'logical span changed on zoom',
      ).to.be.greaterThan(0.25);
      const y = readPriceLiveY(win);
      expect(
        Math.abs(y.span - ySpanBeforeZoom),
        'Y span scales with bar span',
      ).to.be.greaterThan(Y_SPAN_MIN_DELTA);
      const impliedRatio = y.span / logicalSpan;
      expect(impliedRatio, 'implied Y/bar after zoom').to.be.closeTo(
        lockedRatio,
        lockedRatio * RATIO_REL_SLACK + 1e-9,
      );
    });

    cy.window().then((win) => {
      const y = readPriceLiveY(win);
      midBeforePan = (y.from + y.to) / 2;
      lockedRatio = Number(readPriceLock(win).priceRangePerBar);
      expect(readOt(win).pan(-12), 'pan while locked').to.eq(true);
    });

    cy.window({ timeout: 10_000 }).should((win) => {
      const lock = readPriceLock(win);
      expect(lock.locked, 'still locked after pan').to.eq(true);
      expect(
        Number(lock.priceRangePerBar),
        'ratio stable after pan',
      ).to.be.closeTo(lockedRatio, lockedRatio * RATIO_REL_SLACK + 1e-9);
      const y = readPriceLiveY(win);
      const mid = (y.from + y.to) / 2;
      expect(mid, 'Y mid stable after pan').to.be.closeTo(
        midBeforePan,
        Math.abs(midBeforePan) * MID_REL_SLACK + 1e-6,
      );
    });

    selectChartInterval('1 day');
    waitLoadSettled(':1d:', '1d after lock TF');

    cy.window({ timeout: 15_000 }).should((win) => {
      const lock = readPriceLock(win);
      expect(lock.locked, 'unlocked on 1d with empty storage').to.eq(false);
      expect(lock.priceRangePerBar, 'no ratio on unlocked 1d').to.eq(null);
      assertCandlesSettledPlacement(win, '1d unlocked autofit');
      assertAutofitYCoversVisible(win, '1d autofit after lock reload');
    });

    openPriceYAxisMenu();
    cy.contains('[role="menuitem"]', 'Lock price / bar ratio', {
      timeout: 5_000,
    })
      .should('be.visible')
      .click({ force: true });

    let ratio1d = 0;
    cy.window({ timeout: 10_000 }).should((win) => {
      const lock = readPriceLock(win);
      expect(lock.locked, 'locked on 1d').to.eq(true);
      ratio1d = Number(lock.priceRangePerBar);
      expect(ratio1d, '1d ratio > 0').to.be.greaterThan(0);
    });

    selectChartInterval('4 hours');
    waitLoadSettled(':4h:', '4h restore lock key');

    cy.window({ timeout: 15_000 }).should((win) => {
      const lock = readPriceLock(win);
      expect(lock.locked, '4h lock restored from storage').to.eq(true);
      expect(
        Number(lock.priceRangePerBar),
        '4h ratio restored (not 1d)',
      ).to.be.closeTo(lockedRatio, lockedRatio * RATIO_REL_SLACK + 1e-9);
      expect(ratio1d, '1d was locked earlier').to.be.greaterThan(0);
    });
  });
});

function openPriceYAxisMenu(): void {
  cy.get('app-price-chart')
    .first()
    .find('.price-chart__container')
    .should('be.visible')
    .then(($el) => {
      const width = $el[0]!.getBoundingClientRect().width;
      cy.wrap($el).rightclick(width - 10, 40, { force: true });
    });
}

function priceChartPointerTarget(
  $host: JQuery<HTMLElement>,
): JQuery<HTMLElement> {
  const canvas = $host.find('canvas');
  if (canvas.length) {
    return canvas.first();
  }
  return $host.find('[role="img"][aria-label^="Price chart"]').first();
}
