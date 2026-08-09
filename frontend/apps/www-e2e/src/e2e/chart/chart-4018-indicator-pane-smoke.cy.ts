// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * chart-4018 — indicator pane (Bollinger) mounts after type change.
 */

import { setSectionChartType } from '../../support/center-sections';
import { waitLoadSettled } from '../../support/chart-dump';

const CHART_LOAD_DEBUG_STORAGE_KEY = 'open-trading.chart-load-debug';

describe('chart / chart-4018 indicator pane smoke', () => {
  it('switches section to Bollinger and keeps host visible', () => {
    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.setItem(CHART_LOAD_DEBUG_STORAGE_KEY, '1');
      },
    });
    cy.closeDisclaimer();
    waitLoadSettled(':1d:', 'first paint');
    cy.get('select[aria-label="Chart type for section 3"]').should(
      'have.value',
      'rsi',
    );
    cy.get('app-rsi-chart').should('exist');
    setSectionChartType('3', 'bollinger');
    cy.get('app-bollinger-chart', { timeout: 15_000 }).should('exist');
    cy.get('app-price-chart').should('exist');
  });
});
