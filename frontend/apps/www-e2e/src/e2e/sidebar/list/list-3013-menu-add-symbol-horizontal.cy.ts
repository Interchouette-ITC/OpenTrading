// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * list-3013 — menu Add Symbol opens the same Add Symbol modal as sidebar.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertWatchlistFiveAssetsVisible,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';
import {
  closeMarketPicker,
  openMarketPickerFromMenu,
  openMarketPickerFromSidebar,
} from '../../../support/market-picker';

const SHOT_ID = '3013-list-1-menu-add-symbol-horizontal';

describe('sidebar / list / list-3013 menu add symbol horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('List', SHOT_ID);
  });

  it('list-3013-menu-add-symbol-horizontal: menu and sidebar open Add Symbol', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    openMarketPickerFromMenu();
    cy.get('.market-picker__tabs').should('exist');
    closeMarketPicker();

    openMarketPickerFromSidebar();
    cy.get('.market-picker__tabs').should('exist');
    closeMarketPicker();

    cy.screenshotUi('List', SHOT_ID);
  });
});
