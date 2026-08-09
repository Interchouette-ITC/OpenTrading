// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * App boot basics: root host, center chart host, first-paint settle once.
 */

import { readChartLoadDump, waitLoadSettled } from '../../support/chart-dump';

const CHART_LOAD_DEBUG_STORAGE_KEY = 'open-trading.chart-load-debug';
const DEFAULT_LOAD_TOKEN = ':1d:';

describe('shell / shell-5001 app boot', () => {
  it('boots with center chart host and settles once on first paint', () => {
    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.setItem(CHART_LOAD_DEBUG_STORAGE_KEY, '1');
        win.localStorage.removeItem('chart-interval');
      },
    });
    cy.closeDisclaimer();

    cy.get('app-root').should('exist');
    cy.get('app-center-sections').should('exist');
    cy.get('app-price-chart').should('exist');
    cy.get('.price-chart__container').should('be.visible');

    waitLoadSettled(DEFAULT_LOAD_TOKEN, 'first paint 1d');
    cy.window({ timeout: 15_000 }).should((win) => {
      const dump = readChartLoadDump(win);
      expect(dump.failed, dump.failureReason ?? 'first paint failed').to.eq(
        false,
      );
      const settled = dump.events.filter(
        (event) =>
          event.event === 'load_settled' &&
          typeof event.loadId === 'string' &&
          event.loadId.includes(DEFAULT_LOAD_TOKEN),
      );
      expect(settled.length, 'load_settled once for default 1d').to.eq(1);
    });
  });
});
