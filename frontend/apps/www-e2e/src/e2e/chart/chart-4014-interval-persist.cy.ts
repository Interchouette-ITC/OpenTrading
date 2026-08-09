// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * chart-4014 — toolbar interval persists across reload.
 */

import { selectChartInterval, waitLoadSettled } from '../../support/chart-dump';

const CHART_LOAD_DEBUG_STORAGE_KEY = 'open-trading.chart-load-debug';
const CHART_INTERVAL_KEY = 'chart-interval';

describe('chart / chart-4014 interval persist', () => {
  it('persists 4h toolbar interval across reload', () => {
    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.setItem(CHART_LOAD_DEBUG_STORAGE_KEY, '1');
        win.localStorage.removeItem(CHART_INTERVAL_KEY);
      },
    });
    cy.closeDisclaimer();
    selectChartInterval('4 hours');
    waitLoadSettled(':4h:', '4h before reload');

    cy.window().should((win) => {
      expect(JSON.parse(win.localStorage.getItem(CHART_INTERVAL_KEY)!)).to.eq(
        '240',
      );
    });

    cy.reload();
    cy.closeDisclaimer();
    waitLoadSettled(':4h:', '4h after reload');
    cy.get('[role="radio"][aria-label="4 hours"][aria-checked="true"]').should(
      'exist',
    );
    cy.window().should((win) => {
      expect(JSON.parse(win.localStorage.getItem(CHART_INTERVAL_KEY)!)).to.eq(
        '240',
      );
    });
  });
});
