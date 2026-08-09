// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * shell-5026 — LLM Settings Ollama URL persists after Save + reload.
 */

import {
  clickTopbarMenuItem,
  openTopbarBrandMenu,
  visitShellHome,
} from '../../support/shell';

const OLLAMA_URL = 'http://localhost:11434';

describe('shell / shell-5026 llm settings save', () => {
  it('saves ollama URL and keeps it after reload', () => {
    visitShellHome();
    openTopbarBrandMenu();
    clickTopbarMenuItem('LLM Settings');
    cy.contains('.modal-title, [role="dialog"]', /LLM/i).should('exist');
    cy.get('#llm-settings-ollama-url')
      .should('exist')
      .clear({ force: true })
      .type(OLLAMA_URL, { force: true });
    cy.get('button.llm-settings__btn--primary')
      .should('exist')
      .click({ force: true });

    // Vault persist is async (IndexedDB); reopen and assert before reload.
    openTopbarBrandMenu();
    clickTopbarMenuItem('LLM Settings');
    cy.get('#llm-settings-ollama-url', { timeout: 15_000 }).should(
      'have.value',
      OLLAMA_URL,
    );
    cy.get('.modal.modal--visible .btn-close, button[aria-label="Close"]')
      .first()
      .click({ force: true });

    cy.reload();
    cy.closeDisclaimer();
    openTopbarBrandMenu();
    clickTopbarMenuItem('LLM Settings');
    cy.get('#llm-settings-ollama-url', { timeout: 20_000 }).should(
      'have.value',
      OLLAMA_URL,
    );
  });
});
