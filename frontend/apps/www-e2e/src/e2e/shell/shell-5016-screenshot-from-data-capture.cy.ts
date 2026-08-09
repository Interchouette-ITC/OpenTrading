// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * shell-5016 — from-data capture yields PNG with from-data origin label.
 */

import {
  clickScreenshotCapture,
  visitAndOpenScreenshots,
} from '../../support/screenshot';

describe('shell / shell-5016 screenshot from-data capture', () => {
  it('captures from-data Price for current TF', () => {
    visitAndOpenScreenshots();
    cy.contains('.screenshot-modal__from-data-label', /Price/)
      .parents('.screenshot-modal__from-data-group')
      .find('.screenshot-modal__chip--current input')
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
        'at least one from-data label',
      ).to.eq(true);
    });
  });
});
