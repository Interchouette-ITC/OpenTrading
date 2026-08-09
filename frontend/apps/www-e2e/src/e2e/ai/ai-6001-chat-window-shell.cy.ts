// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ai-6001 — /ai-chat standalone panel shell.
 */

import { visitAiChat } from '../../support/ai-chat';

describe('ai / ai-6001 chat window shell', () => {
  it('loads standalone AI chat panel', () => {
    visitAiChat();
    cy.get('.ai-chat-panel--standalone-window').should('exist');
    cy.get('button[aria-label="Provider and models"]').should('exist');
    cy.get('button[aria-label="Configure precomputed data"]').should('exist');
  });
});
