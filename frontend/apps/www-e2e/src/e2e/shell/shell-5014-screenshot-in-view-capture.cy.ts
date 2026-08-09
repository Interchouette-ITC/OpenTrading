// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * shell-5014 — in-view capture of Price section → ≥1 stored image.
 */

import {
  clickScreenshotCapture,
  visitAndOpenScreenshots,
} from '../../support/screenshot';

describe('shell / shell-5014 screenshot in-view capture', () => {
  it('captures in-view Price and shows result thumbs', () => {
    visitAndOpenScreenshots();
    cy.contains('.screenshot-modal__check-label', /Price/)
      .find('input.screenshot-modal__check-input')
      .check({ force: true });
    clickScreenshotCapture();
    cy.contains('.screenshot-modal__result-intro', 'stored in memory', {
      timeout: 30_000,
    }).should('exist');
    cy.get('.screenshot-modal__thumb-item').should('have.length.at.least', 1);
    cy.get('.screenshot-modal__thumb-label')
      .first()
      .should(($el) => {
        expect($el.text().toLowerCase()).to.match(/in view|price/);
      });
  });
});
