// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * shell-5025 — multi-capture ZIP download smoke.
 */

import {
  clickScreenshotCapture,
  visitAndOpenScreenshots,
} from '../../support/screenshot';

describe('shell / shell-5025 zip download', () => {
  it('exposes Download ZIP after captures', () => {
    visitAndOpenScreenshots();
    cy.contains('.screenshot-modal__check-label', /Price/)
      .find('input.screenshot-modal__check-input')
      .check({ force: true });
    clickScreenshotCapture();
    cy.contains('.screenshot-modal__result-intro', 'stored in memory', {
      timeout: 60_000,
    }).should('exist');
    cy.get('.screenshot-modal__thumb-item').should('have.length.at.least', 1);

    cy.contains('.app-modal__btn', 'Back').click({ force: true });
    cy.contains('.screenshot-modal__check-label', /Vols|Volume|MACD|RSI/)
      .first()
      .find('input.screenshot-modal__check-input')
      .check({ force: true });
    clickScreenshotCapture();
    cy.get('.screenshot-modal__thumb-item', { timeout: 60_000 }).should(
      'have.length.at.least',
      2,
    );

    cy.contains(
      'a.screenshot-modal__download-link, a, button',
      /Download ZIP/i,
      {
        timeout: 30_000,
      },
    ).should('exist');
  });
});
