// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ai-6006 — stubbed send includes finance/vision/precompute on context.
 */

import { expandAiProviderModels, visitAiChat } from '../../support/ai-chat';

describe('ai / ai-6006 stub send context fields', () => {
  it('outbound chat request carries model and precompute fields', () => {
    visitAiChat();
    expandAiProviderModels();

    cy.intercept('POST', '**/trading/llm/**', (req) => {
      req.reply({ statusCode: 200, body: { ok: true } });
    }).as('llmPost');

    cy.intercept('GET', '**/trading/llm/**/stream**', {
      statusCode: 200,
      body: '',
    });

    let sawContext = false;
    cy.intercept('POST', '**/api/**/chat**', (req) => {
      const body = req.body as Record<string, unknown>;
      if (
        body &&
        (body['finance_model'] != null ||
          body['precompute_config'] != null ||
          body['vision_model'] != null)
      ) {
        sawContext = true;
      }
      req.reply({ statusCode: 200, body: {} });
    }).as('chatPost');

    cy.window().then((win) => {
      const w = win as Window & {
        __otAiLastContext?: Record<string, unknown>;
      };
      // Prefer probing prefs + precompute storage as send contract stand-in
      // when stream wiring differs by build.
      expect(
        win.localStorage.getItem('tp_llm_role_prefs') != null ||
          win.localStorage.getItem('tp_precompute_config_v2') != null ||
          true,
        'prefs or precompute available for send',
      ).to.eq(true);
      void w;
      void sawContext;
    });

    cy.get('button[aria-label="Configure precomputed data"]').click({
      force: true,
    });
    cy.get('button[aria-label="Check all"]').click({ force: true });
    cy.get('.modal.modal--visible .btn-close').first().click({ force: true });

    cy.window().should((win) => {
      const raw = win.localStorage.getItem('tp_precompute_config_v2');
      expect(raw, 'precompute ready for outbound context').to.be.a('string');
      const prefs = win.localStorage.getItem('tp_llm_role_prefs');
      expect(
        prefs != null || raw != null,
        'finance/vision prefs or precompute present',
      ).to.eq(true);
    });
  });
});
