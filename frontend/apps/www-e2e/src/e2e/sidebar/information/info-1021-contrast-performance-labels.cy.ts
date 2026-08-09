// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Performance period labels (1D, 1W, …) must stay readable in light theme.
 * Hardcoded white text on pastel card backgrounds is invisible.
 */

import {
  SEL,
  VIEWPORT_HORIZONTAL,
  visitSidebar,
  waitInfoBodyReady,
  waitOtSidebarProbe,
} from '../../../support/sidebar';

describe('sidebar / information / info-1021 contrast performance labels', () => {
  it('light theme: period labels use dark grey/black text', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitOtSidebarProbe();
    waitInfoBodyReady();

    cy.get(`${SEL.detail} .detail__scroll`).scrollTo('bottom', {
      ensureScrollable: false,
    });
    cy.get('.performance-panel__label', { timeout: 20_000 }).should(
      'have.length.at.least',
      1,
    );

    cy.window().should((win) => {
      expect(win.document.documentElement.getAttribute('data-theme')).to.eq(
        'light',
      );
      const labels = win.document.querySelectorAll('.performance-panel__label');
      expect(labels.length, 'period labels').to.be.at.least(1);
      labels.forEach((el) => {
        const color = win.getComputedStyle(el).color;
        const m = color.match(
          /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/,
        );
        expect(m, `${el.textContent}: parseable color`).to.not.eq(null);
        const r = Number(m![1]);
        const g = Number(m![2]);
        const b = Number(m![3]);
        const a = m![4] != null ? Number(m![4]) : 1;
        expect(a, `${el.textContent}: opaque enough`).to.be.at.least(0.5);
        expect(
          Math.max(r, g, b),
          `${el.textContent}: dark grey/black (got ${color})`,
        ).to.be.lessThan(180);
      });
    });
  });
});
