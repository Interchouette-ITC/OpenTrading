// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * shell-5011 — Add section creates a center section host.
 */

import { visitShellHome } from '../../support/shell';

describe('shell / shell-5011 add section', () => {
  it('adds a center section from the topbar', () => {
    visitShellHome();
    cy.get('.center-sections__pane')
      .its('length')
      .then((before) => {
        cy.get('button[aria-label="Add section"]').should('be.visible').click();
        cy.get('.center-sections__pane').should(
          'have.length.at.least',
          before + 1,
        );
      });
  });
});
