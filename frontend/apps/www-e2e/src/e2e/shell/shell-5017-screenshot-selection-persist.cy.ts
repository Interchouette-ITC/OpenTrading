// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * shell-5017 — screenshot selection keys persist across reload.
 */

import { visitShellHome } from '../../support/shell';
import { openScreenshotModalFromTopbar } from '../../support/screenshot';

describe('shell / shell-5017 screenshot selection persist', () => {
  it('keeps selection storage after reload', () => {
    visitShellHome();
    openScreenshotModalFromTopbar();
    cy.contains('.screenshot-modal__check-label', /Price/)
      .find('input.screenshot-modal__check-input')
      .check({ force: true });
    cy.window().should((win) => {
      const raw = win.localStorage.getItem('app-screenshot-selection');
      expect(raw, 'screenshot selection key').to.be.a('string');
      expect(raw!.length, 'selection payload').to.be.greaterThan(2);
    });
    cy.reload();
    cy.closeDisclaimer();
    cy.window().should((win) => {
      const raw = win.localStorage.getItem('app-screenshot-selection');
      expect(raw, 'selection survives reload').to.be.a('string');
      expect(raw!.length).to.be.greaterThan(2);
    });
  });
});
