// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * chart-4016 — unsupported stored interval falls back to 1D.
 */

import { waitLoadSettled } from '../../support/chart-dump';

const CHART_LOAD_DEBUG_STORAGE_KEY = 'open-trading.chart-load-debug';
const CHART_INTERVAL_KEY = 'chart-interval';

describe('chart / chart-4016 exchange interval fallback', () => {
  it('falls back to 1D when stored interval is unsupported', () => {
    cy.intercept('GET', '**/api/markets/exchanges', {
      statusCode: 200,
      body: [
        {
          exchange_id: 1,
          exchange: 'Binance',
          supported_market_types: ['spot'],
          supported_intervals: ['1h', '4h', '1d'],
          capabilities: {
            intervals: { spot: ['1h', '4h', '1d'] },
          },
          symbol_format: 'concat',
        },
      ],
    }).as('limitedExchanges');

    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.setItem(CHART_LOAD_DEBUG_STORAGE_KEY, '1');
        win.localStorage.setItem(CHART_INTERVAL_KEY, JSON.stringify('1'));
      },
    });
    cy.closeDisclaimer();
    cy.wait('@limitedExchanges');
    waitLoadSettled(':1d:', 'fallback 1D');

    cy.get('[role="radio"][aria-label="1 day"][aria-checked="true"]').should(
      'exist',
    );
    cy.window().should((win) => {
      expect(JSON.parse(win.localStorage.getItem(CHART_INTERVAL_KEY)!)).to.eq(
        '1D',
      );
    });
  });
});
