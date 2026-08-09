// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ai-6005 — Precomputed data configuration modal (D).
 */

import { visitAiChat } from '../../support/ai-chat';

describe('ai / ai-6005 precompute config modal', () => {
  it('opens precompute modal, toggles chips, persists', () => {
    visitAiChat();
    cy.get('button[aria-label="Configure precomputed data"]')
      .should('exist')
      .click({ force: true });
    cy.get('#precompute-config-modal-title').should('exist');
    cy.contains('.modal-title', /Precomputed data/i).should('exist');
    cy.get('button[aria-label="Check all"]').should('exist').click({
      force: true,
    });
    cy.get('button[aria-label="Uncheck all"]').should('exist').click({
      force: true,
    });
    cy.get('button[aria-label="Check all"]').click({ force: true });
    cy.get('.modal.modal--visible .btn-close, button[aria-label="Close"]')
      .first()
      .click({ force: true });
    cy.window().should((win) => {
      const raw = win.localStorage.getItem('tp_precompute_config_v2');
      expect(raw, 'precompute config').to.be.a('string');
    });
  });
});
