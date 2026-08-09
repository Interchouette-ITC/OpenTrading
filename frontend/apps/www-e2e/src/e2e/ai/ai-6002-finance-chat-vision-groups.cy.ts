// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ai-6002 — Provider/Models shows Finance / Chat / Vision groups.
 */

import { expandAiProviderModels, visitAiChat } from '../../support/ai-chat';

describe('ai / ai-6002 finance chat vision groups', () => {
  it('expands Provider/Models with three role stacks', () => {
    visitAiChat();
    expandAiProviderModels();
    cy.get('#ai-chat-panel-finance-provider').should('exist');
    cy.get('#ai-chat-panel-chat-provider').should('exist');
    cy.get('#ai-chat-panel-vision-provider').should('exist');
    cy.contains('.ai-chat-panel__role-stack-title', 'Finance').should('exist');
    cy.contains('.ai-chat-panel__role-stack-title', 'Chat').should('exist');
    cy.contains('.ai-chat-panel__role-stack-title', 'Vision').should('exist');
  });
});
