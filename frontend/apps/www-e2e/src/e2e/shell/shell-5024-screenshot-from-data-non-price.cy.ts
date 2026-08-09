// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * shell-5024 — from-data capture for a non-Price chart type.
 */

import {
  clickScreenshotCapture,
  visitAndOpenScreenshots,
} from '../../support/screenshot';

describe('shell / shell-5024 from-data non-price', () => {
  it('captures from-data Volume or MACD entry', () => {
    visitAndOpenScreenshots();
    cy.contains('.screenshot-modal__from-data-label', /Vols|Volume|MACD/i)
      .first()
      .parents('.screenshot-modal__from-data-group')
      .find('.screenshot-modal__chip--current input, input[type="checkbox"]')
      .first()
      .check({ force: true });
    clickScreenshotCapture();
    cy.get('.screenshot-modal__thumb-item', { timeout: 60_000 }).should(
      'have.length.at.least',
      1,
    );
    cy.get('.screenshot-modal__thumb-label').should(($labels) => {
      const texts = [...$labels].map((el) =>
        (el.textContent || '').toLowerCase(),
      );
      expect(
        texts.some((t) => t.includes('from data')),
        'from-data origin',
      ).to.eq(true);
    });
  });
});
