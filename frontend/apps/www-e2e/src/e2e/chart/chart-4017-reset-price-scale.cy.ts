// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * chart-4017 — Reset price scale via Y-axis context menu.
 */

import {
  openPriceYAxisMenu,
  readPriceLiveY,
  selectChartInterval,
  selectPriceCandleMode,
  waitLoadSettled,
} from '../../support/chart-dump';

const CHART_LOAD_DEBUG_STORAGE_KEY = 'open-trading.chart-load-debug';

describe('chart / chart-4017 reset price scale', () => {
  it('Reset price scale changes live Y; host stays mounted', () => {
    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.setItem(CHART_LOAD_DEBUG_STORAGE_KEY, '1');
      },
    });
    cy.closeDisclaimer();
    selectChartInterval('4 hours');
    selectPriceCandleMode('Candles');
    waitLoadSettled(':4h:', '4h');

    cy.window({ timeout: 15_000 }).should((win) => {
      expect(readPriceLiveY(win).span, 'Y ready').to.be.greaterThan(0);
    });

    cy.get('app-price-chart')
      .first()
      .find('.price-chart__container')
      .then(($el) => {
        const box = $el[0]!.getBoundingClientRect();
        cy.wrap($el).realMouseWheel({
          deltaY: -400,
          position: { x: box.width / 2, y: box.height / 2 },
        });
      });

    cy.window().then((win) => {
      cy.wrap(readPriceLiveY(win)).as('yZoomed');
    });

    openPriceYAxisMenu();
    cy.contains('[role="menuitem"]', 'Reset price scale', { timeout: 5_000 })
      .should('be.visible')
      .click({ force: true });

    cy.get('app-price-chart').should('exist');
    cy.get('.price-chart__container').should('be.visible');

    cy.get('@yZoomed').then((zoomed) => {
      const z = zoomed as unknown as { from: number; to: number; span: number };
      cy.window({ timeout: 10_000 }).should((win) => {
        const y = readPriceLiveY(win);
        expect(y.span, 'Y after reset').to.be.greaterThan(0);
        const moved =
          Math.abs(y.from - z.from) +
          Math.abs(y.to - z.to) +
          Math.abs(y.span - z.span);
        expect(moved, 'Y moved vs zoomed').to.be.greaterThan(0);
      });
    });
  });
});
