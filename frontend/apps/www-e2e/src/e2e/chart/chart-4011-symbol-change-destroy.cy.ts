// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * chart-4011 — symbol change destroys panes and re-settles.
 */

import {
  countPaneDestroyEvents,
  readChartLoadDump,
  waitLoadSettled,
} from '../../support/chart-dump';

const CHART_LOAD_DEBUG_STORAGE_KEY = 'open-trading.chart-load-debug';

describe('chart / chart-4011 symbol change destroy', () => {
  it('switches watchlist symbol and records pane_destroy then settle', () => {
    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.setItem(CHART_LOAD_DEBUG_STORAGE_KEY, '1');
        win.localStorage.removeItem('chart-interval');
      },
    });
    cy.closeDisclaimer();
    waitLoadSettled(':1d:', 'first paint');

    cy.window().then((win) => {
      const before = countPaneDestroyEvents(readChartLoadDump(win));
      cy.wrap(before).as('destroysBefore');
    });

    cy.contains('.watchlist-row', 'ETHUSDT')
      .should('exist')
      .click({ force: true });
    cy.get('.topbar-brand__symbol', { timeout: 15_000 }).should(
      'contain.text',
      'ETHUSDT',
    );
    waitLoadSettled(':1d:', 'after symbol change');

    cy.get('@destroysBefore').then((before) => {
      cy.window().should((win) => {
        const after = countPaneDestroyEvents(readChartLoadDump(win));
        expect(after, 'pane_destroy after symbol change').to.be.greaterThan(
          Number(before),
        );
        const dump = readChartLoadDump(win);
        expect(dump.failed, dump.failureReason ?? 'settle ok').to.eq(false);
      });
    });
  });
});
