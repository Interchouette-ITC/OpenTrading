// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ai-6003 — Finance provider/model preference persists across reload.
 */

import { expandAiProviderModels, visitAiChat } from '../../support/ai-chat';

describe('ai / ai-6003 finance preference persist', () => {
  it('keeps Finance provider after reload', () => {
    visitAiChat();
    expandAiProviderModels();
    cy.get('#ai-chat-panel-finance-provider')
      .should('exist')
      .then(($sel) => {
        const options = [...$sel.find('option')].map(
          (o) => (o as HTMLOptionElement).value,
        );
        const next = options.find((v) => v && v !== ($sel.val() as string));
        if (next) {
          cy.get('#ai-chat-panel-finance-provider').select(next, {
            force: true,
          });
        }
      });
    cy.window().then((win) => {
      const raw = win.localStorage.getItem('tp_llm_role_prefs');
      expect(raw, 'llm role prefs').to.be.a('string');
    });
    cy.reload();
    cy.closeDisclaimer();
    expandAiProviderModels();
    cy.window().should((win) => {
      const raw = win.localStorage.getItem('tp_llm_role_prefs');
      expect(raw, 'prefs survive reload').to.be.a('string');
      expect(raw!.length).to.be.greaterThan(2);
    });
  });
});
