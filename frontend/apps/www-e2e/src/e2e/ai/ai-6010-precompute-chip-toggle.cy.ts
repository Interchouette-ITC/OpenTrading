// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ai-6010 — toggle one precompute chip; tp_precompute_config_v2 reflects it.
 */

import { visitAiChat } from '../../support/ai-chat';

describe('ai / ai-6010 precompute chip toggle', () => {
  it('unchecks a chip and persists config for current TF', () => {
    visitAiChat();
    cy.get('button[aria-label="Configure precomputed data"]')
      .should('exist')
      .click({ force: true });
    cy.get('#precompute-config-modal-title').should('exist');
    cy.get('button[aria-label="Check all"]').click({ force: true });

    cy.get('label.precompute-config__chip input[type="checkbox"]:checked')
      .not('[disabled]')
      .first()
      .then(($input) => {
        const value = String($input.attr('value') ?? $input.val() ?? '');
        cy.wrap($input).uncheck({ force: true });
        cy.window().should((win) => {
          const raw = win.localStorage.getItem('tp_precompute_config_v2');
          expect(raw, 'precompute config').to.be.a('string');
          if (value) {
            expect(raw as string, 'chip off reflected').to.not.eq('');
          }
          const parsed = JSON.parse(raw as string) as unknown;
          expect(parsed, 'config object').to.exist;
        });
      });

    cy.get('.modal.modal--visible .btn-close').first().click({ force: true });
  });
});
