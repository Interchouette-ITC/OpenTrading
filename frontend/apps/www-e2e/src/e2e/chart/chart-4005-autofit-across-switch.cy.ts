// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Unlocked autofit re-applies across TF and Candles↔AH; lock keeps ratio.
 */

import {
  assertAutofitYCoversVisible,
  assertCandlesSettledPlacement,
  assertPolicyYAcrossPanes,
  readOt,
  readPriceLiveY,
  readPriceLock,
  selectChartInterval,
  selectPriceCandleMode,
  waitLoadSettled,
} from '../../support/chart-dump';

const CHART_LOAD_DEBUG_STORAGE_KEY = 'open-trading.chart-load-debug';

describe('chart / chart-4005 autofit across timeframe and mode', () => {
  it('re-autofits Volume/MACD Y on 4h → 1h (visible-data cover)', () => {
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
      assertCandlesSettledPlacement(win, '4h before 1h');
      assertPolicyYAcrossPanes(win, '4h policy', { includeMacd: true });
    });

    selectChartInterval('1 hour');
    waitLoadSettled(':1h:', '1h after 4h');

    cy.window({ timeout: 15_000 }).should((win) => {
      assertCandlesSettledPlacement(win, '1h after TF');
      assertPolicyYAcrossPanes(win, '1h policy', { includeMacd: true });
      expect(readPriceLock(win).locked, 'unlocked after 4h→1h').to.eq(false);
    });
  });

  it('re-autofits Y on 4h → 1d and Candles → AH when unlocked', () => {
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
      assertCandlesSettledPlacement(win, '4h before autofit');
      assertPolicyYAcrossPanes(win, '4h policy', { includeMacd: true });
    });

    openPriceYAxisMenu();
    cy.contains('[role="menuitem"]', 'Auto (fit data to screen)', {
      timeout: 5_000,
    })
      .should('be.visible')
      .click({ force: true });

    cy.window({ timeout: 10_000 }).should((win) => {
      expect(
        readPriceLiveY(win).span,
        'Y after menu autofit',
      ).to.be.greaterThan(0);
      assertAutofitYCoversVisible(win, '4h after menu autofit');
    });

    selectChartInterval('1 day');
    waitLoadSettled(':1d:', '1d after autofit');

    cy.window({ timeout: 15_000 }).should((win) => {
      assertCandlesSettledPlacement(win, '1d after TF');
      assertAutofitYCoversVisible(win, '1d re-autofit');
      assertPolicyYAcrossPanes(win, '1d policy', { includeMacd: true });
      expect(readPriceLock(win).locked, 'unlocked after TF').to.eq(false);
    });

    selectPriceCandleMode('Heikin Ashi');

    cy.window({ timeout: 15_000 }).should((win) => {
      expect(readPriceLiveY(win).span, 'Y after AH').to.be.greaterThan(0);
      assertAutofitYCoversVisible(win, 'AH re-autofit', 'ah_paint_seal');
      expect(readPriceLock(win).locked, 'unlocked after mode').to.eq(false);
    });
  });

  it('unlocks on TF when destination interval has no saved lock', () => {
    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.setItem(CHART_LOAD_DEBUG_STORAGE_KEY, '1');
      },
    });
    cy.closeDisclaimer();

    selectChartInterval('4 hours');
    selectPriceCandleMode('Candles');
    waitLoadSettled(':4h:', '4h lock');

    cy.window({ timeout: 15_000 }).should((win) => {
      expect(readPriceLiveY(win).span, 'Y ready before lock').to.be.greaterThan(
        0,
      );
    });

    cy.window().then((win) => {
      expect(readOt(win).togglePriceLock, 'togglePriceLock probe').to.be.a(
        'function',
      );
      expect(readOt(win).togglePriceLock!(), 'lock via probe').to.eq(true);
    });

    cy.window({ timeout: 10_000 }).should((win) => {
      const lock = readPriceLock(win);
      expect(lock.locked, 'lock enabled').to.eq(true);
      expect(Number(lock.priceRangePerBar), 'lock ratio > 0').to.be.greaterThan(
        0,
      );
    });

    selectChartInterval('1 day');
    waitLoadSettled(':1d:', '1d with lock reload');

    cy.window({ timeout: 15_000 }).should((win) => {
      const lock = readPriceLock(win);
      expect(lock.locked, 'unlocked after TF with empty 1d key').to.eq(false);
      expect(lock.priceRangePerBar, 'no carried 4h ratio').to.eq(null);
      expect(
        readOt(win).priceY()?.span ?? 0,
        'Y span after unlock autofit',
      ).to.be.greaterThan(0);
      assertAutofitYCoversVisible(win, '1d autofit after unlock');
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
