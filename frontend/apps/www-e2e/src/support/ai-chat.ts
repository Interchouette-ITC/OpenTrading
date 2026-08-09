// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { stubLlmApis } from '../support/llm-api-stub';

/** Visits the standalone AI chat route with LLM stubs. */
export function visitAiChat(options?: { visionEmpty?: boolean }): void {
  stubLlmApis(options);
  cy.visit('/ai-chat', {
    onBeforeLoad(win) {
      win.localStorage.removeItem('chart-interval');
    },
  });
  cy.closeDisclaimer();
}

/** Expands the Provider/Models header section. */
export function expandAiProviderModels(): void {
  cy.get('button[aria-label="Provider and models"]')
    .should('exist')
    .click({ force: true });
  cy.get('#ai-chat-panel-models').should(
    'have.class',
    'ai-chat-panel__header-models-fields--expanded',
  );
}
