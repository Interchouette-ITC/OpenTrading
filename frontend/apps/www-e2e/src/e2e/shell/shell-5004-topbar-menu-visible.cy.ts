// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * OpenTrading logo menu in the top bar must stay visible after boot.
 */

const MENU_BTN = 'button.topbar-brand__btn[aria-label="OpenTrading menu"]';
const MENU_PANEL = '.topbar-brand__menu[role="menu"]';

describe('shell / shell-5004 topbar OpenTrading menu', () => {
  beforeEach(() => {
    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.removeItem('chart-interval');
      },
    });
    cy.closeDisclaimer();
  });

  it('keeps the OpenTrading menu button visible after boot', () => {
    cy.get('.layout__topbar-menu').should('be.visible');
    cy.get(MENU_BTN).should('be.visible');
    cy.get(`${MENU_BTN} .topbar-brand__logo`).should('be.visible');
    cy.get(`${MENU_BTN} .topbar-brand__chevron`).should('be.visible');
  });

  it('opens the menu and shows Settings', () => {
    cy.get(MENU_BTN).should('be.visible').click();
    cy.get(MENU_PANEL).should('be.visible');
    cy.contains(`${MENU_PANEL} [role="menuitem"]`, 'Settings').should(
      'be.visible',
    );
  });
});
