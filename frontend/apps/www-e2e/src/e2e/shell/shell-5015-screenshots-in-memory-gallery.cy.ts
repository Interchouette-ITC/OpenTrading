// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * shell-5015 — in-memory gallery: second capture stacks; remove drops count.
 */

import {
  clickScreenshotCapture,
  visitAndOpenScreenshots,
} from '../../support/screenshot';

describe('shell / shell-5015 screenshots in memory gallery', () => {
  it('stacks captures and removes one by label', () => {
    visitAndOpenScreenshots();
    cy.contains('.screenshot-modal__check-label', /Price/)
      .find('input.screenshot-modal__check-input')
      .check({ force: true });
    clickScreenshotCapture();
    cy.get('.screenshot-modal__thumb-item', { timeout: 30_000 }).should(
      'have.length.at.least',
      1,
    );
    cy.contains('.app-modal__btn', 'Back').click({ force: true });
    cy.contains('.screenshot-modal__check-label', /Vols|Volume|MACD/)
      .first()
      .find('input.screenshot-modal__check-input')
      .check({ force: true });
    clickScreenshotCapture();
    cy.get('.screenshot-modal__thumb-item', { timeout: 30_000 }).should(
      'have.length.at.least',
      2,
    );
    cy.get('.screenshot-modal__thumb-item')
      .its('length')
      .then((n) => {
        cy.get('.screenshot-modal__item-delete').first().click({ force: true });
        cy.get('.screenshot-modal__thumb-item').should('have.length', n - 1);
      });
  });
});
