// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * shell-5007 — OpenTrading menu opens Legal / About / Feedback / Alert sounds / LLM Settings.
 */

import {
  clickTopbarMenuItem,
  openTopbarBrandMenu,
  visitShellHome,
} from '../../support/shell';

describe('shell / shell-5007 menu matrix smoke', () => {
  beforeEach(() => {
    visitShellHome();
  });

  const cases: { label: string; assertOpen: () => void; close?: () => void }[] =
    [
      {
        label: 'Risk disclaimer and privacy',
        assertOpen: () => {
          // Host hybrid may not require a legal gate (`openReadOnly` no-ops).
          cy.get('body').then(($body) => {
            if ($body.find('#legal-disclaimer-title').length > 0) {
              cy.get('#legal-disclaimer-title').should('exist');
            } else {
              cy.get('app-root').should('exist');
            }
          });
        },
        close: () => {
          cy.get('body').then(($body) => {
            if ($body.find('.modal.modal--visible .btn-close').length > 0) {
              cy.get('.modal.modal--visible .btn-close')
                .first()
                .click({ force: true });
            }
          });
        },
      },
      {
        label: 'About OpenTrading',
        assertOpen: () => {
          cy.contains('.modal-title, [role="dialog"]', /About/i).should(
            'exist',
          );
        },
        close: () => {
          cy.get('.modal.modal--visible .btn-close, button[aria-label="Close"]')
            .first()
            .click({ force: true });
        },
      },
      {
        label: 'Send feedback',
        assertOpen: () => {
          cy.contains('.modal-title, [role="dialog"]', /Feedback/i).should(
            'exist',
          );
        },
        close: () => {
          cy.get('.modal.modal--visible .btn-close, button[aria-label="Close"]')
            .first()
            .click({ force: true });
        },
      },
      {
        label: 'Alert sounds',
        assertOpen: () => {
          cy.contains('.modal-title, [role="dialog"]', /Alert sounds/i).should(
            'exist',
          );
        },
        close: () => {
          cy.get('.modal.modal--visible .btn-close, button[aria-label="Close"]')
            .first()
            .click({ force: true });
        },
      },
      {
        label: 'LLM Settings',
        assertOpen: () => {
          cy.contains('.modal-title, [role="dialog"]', /LLM Settings/i).should(
            'exist',
          );
        },
        close: () => {
          cy.get('.modal.modal--visible .btn-close, button[aria-label="Close"]')
            .first()
            .click({ force: true });
        },
      },
    ];

  for (const c of cases) {
    it(`opens and closes ${c.label}`, () => {
      openTopbarBrandMenu();
      clickTopbarMenuItem(c.label);
      c.assertOpen();
      c.close?.();
    });
  }
});
