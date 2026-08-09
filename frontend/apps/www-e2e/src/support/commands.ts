// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/// <reference types="cypress" />

import {
  applyDefaultMarketStubsForSpec,
  stubMarketUpstreamApis,
  type MarketStubOptions,
} from './market-api-stub';

/** Must match `LEGAL_VERSION` / `LEGAL_ACCEPTANCE_STORAGE_KEY` in the www app. */
const LEGAL_ACCEPTANCE_STORAGE_KEY = 'ot_legal_acceptance';
const LEGAL_VERSION = '2026-07-09';

function seedLegalAcceptance(win: Window): void {
  win.localStorage.setItem(
    LEGAL_ACCEPTANCE_STORAGE_KEY,
    JSON.stringify({
      version: LEGAL_VERSION,
      acceptedAt: new Date().toISOString(),
      context: 'hosted',
    }),
  );
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Cypress {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    interface Chainable<Subject> {
      /**
       * Closes the legal disclaimer gate.
       * Seeds acceptance in localStorage, then if the modal is open scrolls,
       * checks the acknowledgment box, and clicks accept.
       */
      closeDisclaimer(): Chainable<void>;

      /**
       * Stubs `/api/markets/**` upstream proxies.
       * No-op when `liveMarkets` is set. Prefer the default `beforeEach` policy;
       * call again before `cy.reload()` if needed.
       */
      stubMarketUpstreamApis(options?: MarketStubOptions): Chainable<void>;

      /** Re-applies the default stub policy for this spec (e.g. before reload). */
      stubMarketsForSpec(): Chainable<void>;

      /**
       * Viewport screenshot of the AUT UI into
       * `screenshots/{Info|OB|List|Alerts}/<stem>.cy.png` (flattened by cypress.config).
       * Twin of scenario `{stem}.pw.png` — same stem, different suffix.
       */
      screenshotUi(
        group: 'Info' | 'OB' | 'List' | 'Alerts',
        stem: string,
      ): Chainable<void>;
    }
  }
}

export {};

Cypress.Commands.add('closeDisclaimer', () => {
  cy.window({ log: false }).then((win) => {
    seedLegalAcceptance(win);
  });

  cy.get('body').then(($body) => {
    if ($body.find('#legal-disclaimer-title').length === 0) {
      return;
    }

    cy.get('.legal-disclaimer__content-scroll', { timeout: 15000 })
      .should('be.visible')
      .scrollTo('bottom', { ensureScrollable: false });

    cy.get('.legal-disclaimer__check input')
      .should('not.be.disabled')
      .check({ force: true });

    cy.contains('button', 'I understand and accept')
      .should('not.be.disabled')
      .click();

    cy.get('#legal-disclaimer-title').should('not.exist');
  });
});

Cypress.Commands.add(
  'stubMarketUpstreamApis',
  (options?: MarketStubOptions) => {
    stubMarketUpstreamApis(options);
  },
);

Cypress.Commands.add('stubMarketsForSpec', () => {
  applyDefaultMarketStubsForSpec();
});

Cypress.Commands.add(
  'screenshotUi',
  (group: 'Info' | 'OB' | 'List' | 'Alerts', stem: string) => {
    // `{Group}--{stem}` — no `/` — so Cypress does not nest dirs; config flattens to `{stem}.cy.png`.
    cy.screenshot(`${group}--${stem}`, {
      capture: 'viewport',
      overwrite: true,
    });
  },
);
