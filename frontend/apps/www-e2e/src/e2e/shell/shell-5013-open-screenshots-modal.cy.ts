// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * shell-5013 — open Screenshots modal (topbar + menu).
 */

import {
  clickTopbarMenuItem,
  openTopbarBrandMenu,
  visitShellHome,
} from '../../support/shell';
import { openScreenshotModalFromTopbar } from '../../support/screenshot';

describe('shell / shell-5013 open screenshots modal', () => {
  it('opens from topbar camera', () => {
    visitShellHome();
    openScreenshotModalFromTopbar();
    cy.contains('.modal-title', /Screenshot/i).should('exist');
    cy.get('.screenshot-modal__check-list').should('exist');
  });

  it('opens from OpenTrading menu', () => {
    visitShellHome();
    openTopbarBrandMenu();
    clickTopbarMenuItem('Screenshots');
    cy.contains('.modal-title', /Screenshot/i).should('exist');
  });
});
