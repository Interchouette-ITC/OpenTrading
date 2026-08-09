// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * chart-4019 — Download snapshot from Y-axis context menu (not Screenshots modal).
 */

import {
  openPriceYAxisMenu,
  selectChartInterval,
  selectPriceCandleMode,
  waitLoadSettled,
} from '../../support/chart-dump';

const CHART_LOAD_DEBUG_STORAGE_KEY = 'open-trading.chart-load-debug';

describe('chart / chart-4019 download snapshot', () => {
  it('Download snapshot triggers createObjectURL blob', () => {
    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.setItem(CHART_LOAD_DEBUG_STORAGE_KEY, '1');
      },
    });
    cy.closeDisclaimer();
    selectChartInterval('4 hours');
    selectPriceCandleMode('Candles');
    waitLoadSettled(':4h:', '4h');

    cy.window().then((win) => {
      cy.stub(win.URL, 'createObjectURL').callsFake((blob: Blob) => {
        expect(blob, 'snapshot blob').to.be.instanceOf(win.Blob);
        expect(blob.type, 'png mime').to.match(/image\/png/);
        return 'blob:cypress-snapshot';
      });
    });

    openPriceYAxisMenu();
    cy.contains('[role="menuitem"]', 'Download snapshot', { timeout: 5_000 })
      .should('be.visible')
      .click({ force: true });

    cy.window().should((win) => {
      expect(win.URL.createObjectURL).to.have.been.called;
    });
    cy.contains('.modal-title', /Screenshot/i).should('not.exist');
  });
});
