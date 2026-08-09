// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** Topbar / OpenTrading menu helpers for shell e2e. */

export const TOPBAR_MENU_BTN =
  'button.topbar-brand__btn[aria-label="OpenTrading menu"]';
export const TOPBAR_MENU_PANEL = '.topbar-brand__menu[role="menu"]';

/** Visits home and dismisses disclaimer. */
export function visitShellHome(): void {
  cy.visit('/', {
    onBeforeLoad(win) {
      win.localStorage.removeItem('chart-interval');
    },
  });
  cy.closeDisclaimer();
}

/** Opens the OpenTrading brand menu. */
export function openTopbarBrandMenu(): void {
  cy.get(TOPBAR_MENU_BTN).should('be.visible').click();
  cy.get(TOPBAR_MENU_PANEL).should('be.visible');
}

/** Clicks a brand menu item by visible label. */
export function clickTopbarMenuItem(label: string): void {
  cy.contains(`${TOPBAR_MENU_PANEL} [role="menuitem"]`, label)
    .should('be.visible')
    .click();
}
