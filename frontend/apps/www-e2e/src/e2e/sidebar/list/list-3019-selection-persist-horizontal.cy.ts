// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * list-3019 — row select updates topbar symbol and survives reload.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertWatchlistFiveAssetsVisible,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '3019-list-1-selection-persist-horizontal';
const DETAIL_SELECTION_KEY = 'open-trading.widgetbar.detail-selection';

describe('sidebar / list / list-3019 selection persist horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('List', SHOT_ID);
  });

  it('list-3019-selection-persist-horizontal: ETHUSDT survives reload', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    cy.contains('.watchlist-row', 'ETHUSDT').should('exist').click({
      force: true,
    });
    cy.get('.topbar-brand__symbol', { timeout: 15_000 }).should(
      'contain.text',
      'ETHUSDT',
    );
    cy.window().should((win) => {
      const raw = win.localStorage.getItem(DETAIL_SELECTION_KEY);
      expect(raw, 'detail selection').to.be.a('string');
      const parsed = JSON.parse(raw as string) as { symbol?: string };
      expect(parsed.symbol).to.eq('ETHUSDT');
    });

    cy.reload();
    cy.closeDisclaimer();
    waitAppUiReady();

    cy.get('.topbar-brand__symbol', { timeout: 15_000 }).should(
      'contain.text',
      'ETHUSDT',
    );
    cy.window().should((win) => {
      const parsed = JSON.parse(
        win.localStorage.getItem(DETAIL_SELECTION_KEY) as string,
      ) as { symbol?: string };
      expect(parsed.symbol).to.eq('ETHUSDT');
    });

    cy.screenshotUi('List', SHOT_ID);
  });
});
