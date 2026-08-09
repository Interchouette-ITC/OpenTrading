// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * list-3018 — empty watchlist shows empty copy + Add symbol affordance.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertWatchlistFiveAssetsVisible,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '3018-list-1-empty-state-horizontal';
const LIST_NAME = 'E2E Empty List';

describe('sidebar / list / list-3018 empty state horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('List', SHOT_ID);
  });

  it('list-3018-empty-state-horizontal: new list empty then cleanup', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    cy.get('[data-name="watchlists-button"]').should('be.visible').click();
    cy.get('.watchlist-list-selector__menu').should('exist');
    cy.get('.watchlist-list-selector__item--add').click({ force: true });
    cy.get('.app-modal__input').should('be.visible').clear().type(LIST_NAME);
    cy.get('.app-modal__btn--primary').should('be.visible').click();

    cy.get('[data-name="watchlists-button"]').should('contain.text', LIST_NAME);
    cy.get('.watchlist-empty').should('exist');
    cy.contains('.watchlist-empty', 'No symbols in watchlist').should('exist');
    cy.get('.watchlist-empty button').should('exist');

    cy.get('[data-name="watchlists-button"]').click();
    cy.contains('.watchlist-list-selector__item-name', LIST_NAME)
      .parents('.watchlist-list-selector__item')
      .first()
      .find('.watchlist-list-selector__item-delete')
      .click({ force: true });
    cy.get('.watchlist-list-selector__confirm-btn--delete')
      .should('be.visible')
      .click();
    cy.get('[data-name="watchlists-button"]').should(
      'not.contain.text',
      LIST_NAME,
    );
    assertWatchlistFiveAssetsVisible();

    cy.screenshotUi('List', SHOT_ID);
  });
});
