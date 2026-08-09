// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Watchlist floor — CSS min-height / WATCHLIST_MIN_HEIGHT_REM (6rem).
 * Contract: OB may cover the list down to that floor only.
 */

import {
  SEL,
  visitSidebar,
  waitOtSidebarProbe,
} from '../../../support/sidebar';

describe('sidebar / list / list-3003 floor', () => {
  it('watchlist painted height stays at or above 6rem', () => {
    visitSidebar({ clearLayout: true });
    waitOtSidebarProbe();

    cy.get(SEL.watchlist).should('exist');
    cy.window().should((win) => {
      const wl = win.document.querySelector(
        SEL.watchlist,
      ) as HTMLElement | null;
      expect(wl, 'watchlist').to.not.eq(null);
      const rem =
        parseFloat(
          win.getComputedStyle(win.document.documentElement).fontSize,
        ) || 16;
      const minPx = 6 * rem;
      const h = wl!.getBoundingClientRect().height;
      expect(h, 'watchlist height ≥ 6rem').to.be.at.least(minPx - 1);
    });
  });
});
