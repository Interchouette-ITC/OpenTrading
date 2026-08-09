// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * chart-4013 — exchange capabilities disable unsupported interval buttons.
 *
 * Disabled options set aria-label to
 * `${aria} — not available on ${exchange}` (see ChartIntervalCapabilitiesService).
 */

import { waitLoadSettled } from '../../support/chart-dump';

const CHART_LOAD_DEBUG_STORAGE_KEY = 'open-trading.chart-load-debug';

describe('chart / chart-4013 exchange-disabled intervals', () => {
  it('disables intervals outside exchange supported_intervals', () => {
    cy.intercept('GET', '**/api/markets/exchanges', {
      statusCode: 200,
      body: [
        {
          exchange_id: 1,
          exchange: 'Binance',
          supported_market_types: ['spot'],
          supported_intervals: ['1h', '4h', '1d'],
          capabilities: {
            intervals: {
              spot: ['1h', '4h', '1d'],
            },
          },
          symbol_format: 'concat',
        },
      ],
    }).as('limitedExchanges');

    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.setItem(CHART_LOAD_DEBUG_STORAGE_KEY, '1');
        win.localStorage.removeItem('chart-interval');
      },
    });
    cy.closeDisclaimer();
    cy.wait('@limitedExchanges');
    waitLoadSettled(':1d:', 'first paint');

    cy.get('#header-toolbar-intervals').should('exist');
    cy.get('[role="radio"][aria-label*="1 minute"]')
      .should('exist')
      .and('be.disabled');
    cy.get('[role="radio"][aria-label="1 day"]')
      .should('exist')
      .and('not.be.disabled');
    cy.get('[role="radio"][aria-label="4 hours"]')
      .should('exist')
      .and('not.be.disabled');
  });
});
