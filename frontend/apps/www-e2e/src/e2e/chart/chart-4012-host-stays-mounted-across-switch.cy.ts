// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * chart-4012 — interval/mode switch keeps chart host mounted (no blank wipe).
 */

import {
  selectChartInterval,
  selectPriceCandleMode,
  waitLoadSettled,
} from '../../support/chart-dump';

const CHART_LOAD_DEBUG_STORAGE_KEY = 'open-trading.chart-load-debug';

describe('chart / chart-4012 host stays mounted across switch', () => {
  it('keeps price chart container mounted across TF and mode', () => {
    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.setItem(CHART_LOAD_DEBUG_STORAGE_KEY, '1');
      },
    });
    cy.closeDisclaimer();
    waitLoadSettled(':1d:', 'first paint');

    cy.get('app-price-chart').should('exist');
    cy.get('.price-chart__container').should('be.visible');

    selectChartInterval('4 hours');
    waitLoadSettled(':4h:', '4h');
    cy.get('app-price-chart').should('exist');
    cy.get('.price-chart__container').should('be.visible');

    selectPriceCandleMode('Heikin Ashi');
    waitLoadSettled(':4h:', 'AH on 4h');
    cy.get('app-price-chart').should('exist');
    cy.get('.price-chart__container').should('be.visible');

    selectChartInterval('1 day');
    waitLoadSettled(':1d:', 'back to 1d');
    cy.get('app-price-chart').should('exist');
    cy.get('.price-chart__container').should('be.visible');
  });
});
