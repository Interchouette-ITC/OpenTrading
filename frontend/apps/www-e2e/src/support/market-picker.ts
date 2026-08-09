// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** Market picker helpers shared by list-3013+ specs. */

import { clickTopbarMenuItem, openTopbarBrandMenu } from './shell';

/** Opens Add Symbol from the sidebar add button. */
export function openMarketPickerFromSidebar(): void {
  cy.get('[data-name="add-symbol-button"]').should('be.visible').click();
  cy.contains('.modal-title', 'Add Symbol').should('exist');
  cy.get('.market-picker').should('exist');
}

/** Opens Add Symbol from the OpenTrading brand menu. */
export function openMarketPickerFromMenu(): void {
  openTopbarBrandMenu();
  clickTopbarMenuItem('Add Symbol');
  cy.contains('.modal-title', 'Add Symbol').should('exist');
  cy.get('.market-picker').should('exist');
}

/** Closes the visible Add Symbol modal. */
export function closeMarketPicker(): void {
  cy.get('.modal.modal--visible .btn-close').click({ force: true });
  cy.get('.modal.modal--visible').should('not.exist');
}

/** Selects a market-picker tab by visible label. */
export function selectMarketPickerTab(label: string): void {
  cy.contains(
    '[role="tablist"][aria-label="Market picker views"] [role="tab"]',
    label,
  )
    .should('exist')
    .click({ force: true });
}

/**
 * Types into Search (≥3 chars) and clicks Add to watchlist on a result row
 * matching `pairText` (e.g. SOL or SOLUSDT).
 */
export function addSymbolViaSearch(query: string, pairText: string): void {
  selectMarketPickerTab('Search');
  cy.get('#market-picker-search-input')
    .should('exist')
    .clear({ force: true })
    .type(query, { force: true });
  cy.contains('.market-picker-row', pairText, { timeout: 20_000 })
    .should('exist')
    .find('button[aria-label="Add to watchlist"]')
    .click({ force: true });
}
