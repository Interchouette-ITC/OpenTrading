// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ai-6009 — vision path available; Attach menu offers Add current screenshots.
 *
 * Capture thumbs are covered by shell-5014+; `/ai-chat` has no center in-view panes.
 */

import { expandAiProviderModels, visitAiChat } from '../../support/ai-chat';

describe('ai / ai-6009 attach screenshot', () => {
  it('vision provider present and Attach menu offers add screenshots', () => {
    visitAiChat();
    expandAiProviderModels();
    cy.get('#ai-chat-panel-vision-provider').should('exist');
    cy.contains('.ai-chat-panel__role-stack-title', /Vision/i).should('exist');

    cy.get('button[aria-label="Attach"]')
      .should('exist')
      .click({ force: true });
    cy.contains('[role="menuitem"], button', /Add current screenshots/i).should(
      'exist',
    );
    cy.get('button[aria-label="Capture screenshots"]').should('exist');
  });
});
