// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ai-6008 — conversation list create / switch / delete smoke.
 */

import { visitAiChat } from '../../support/ai-chat';

const CONV_A = {
  id: 101,
  symbol: 'BTCUSDT',
  user_id: 'e2e',
  messages: [],
  created_at: '2026-01-01T00:00:00Z',
};
const CONV_B = {
  id: 102,
  symbol: 'ETHUSDT',
  user_id: 'e2e',
  messages: [],
  created_at: '2026-01-02T00:00:00Z',
};

describe('ai / ai-6008 conversation crud', () => {
  it('lists conversations and can create then delete', () => {
    let list = [CONV_A];
    cy.intercept('GET', '**/conversations*', (req) => {
      if (req.url.includes('/messages')) {
        req.continue();
        return;
      }
      req.reply({ statusCode: 200, body: { conversations: list } });
    }).as('listConversations');
    cy.intercept('POST', '**/conversations', (req) => {
      const body = req.body as { symbol?: string };
      const created = {
        ...CONV_B,
        symbol: body?.symbol ?? CONV_B.symbol,
        id: 102,
      };
      list = [...list.filter((c) => c.id !== created.id), created];
      req.reply({ statusCode: 200, body: created });
    }).as('createConversation');
    cy.intercept('DELETE', '**/conversations/*', (req) => {
      list = list.filter((c) => !req.url.includes(`/${c.id}`));
      req.reply({ statusCode: 200, body: {} });
    }).as('deleteConversation');

    visitAiChat();
    cy.wait('@listConversations');

    // Wide layouts start with the drawer open; only expand when collapsed.
    cy.get('button[aria-label="Conversations"]').then(($btn) => {
      if ($btn.attr('aria-expanded') !== 'true') {
        cy.wrap($btn).click({ force: true });
      }
    });
    cy.contains('.ai-chat-panel__sidebar-title', 'Conversations', {
      timeout: 15_000,
    }).should('exist');
    cy.contains('.ai-chat-panel__conv-symbol', 'BTCUSDT', {
      timeout: 10_000,
    }).should('exist');

    cy.get('button[aria-label^="New conversation"]')
      .should('exist')
      .click({ force: true });
    cy.wait('@createConversation');

    cy.get('button[aria-label="Conversations"]').then(($btn) => {
      if ($btn.attr('aria-expanded') !== 'true') {
        cy.wrap($btn).click({ force: true });
      }
    });
    cy.get('button[aria-label="Delete conversation"]')
      .first()
      .click({ force: true });
    cy.contains('.app-modal__btn--primary', /Delete/i)
      .should('exist')
      .click({ force: true });
    cy.wait('@deleteConversation');
  });
});
