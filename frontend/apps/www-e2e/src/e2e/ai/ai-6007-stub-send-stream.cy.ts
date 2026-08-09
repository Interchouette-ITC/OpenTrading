// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ai-6007 — stub WS send streams chunk/done into the thread.
 */

import { visitAiChat } from '../../support/ai-chat';

describe('ai / ai-6007 stub send stream', () => {
  it('renders assistant chunk from fake LLM chat stream', () => {
    visitAiChat();
    // Send is enabled before models load; clicking then only flashes
    // "Wait for the model list to load" and sends nothing.
    cy.get('#ai-chat-panel-chat-model').should(($select) => {
      expect($select.val(), 'chat model selected').to.be.a('string').and.not.be
        .empty;
    });
    cy.get('.ai-chat-panel__textarea')
      .should('exist')
      .clear({ force: true })
      .type('hello stub', { force: true });
    cy.get('button[aria-label="Send message"]')
      .should('be.enabled')
      .click({ force: true });
    cy.contains(
      '.ai-chat-panel__msg--assistant .ai-chat-panel__msg-content, .ai-chat-panel__msg--assistant',
      'Hello from stub',
      { timeout: 20_000 },
    ).should('exist');
  });
});
