// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * alerts-6003 — drag Recent to max Y; no list min floor.
 */

import {
  SEL_ALERTS,
  dragRecentHeader,
  visitAlerts,
} from '../../support/alerts';
import { VIEWPORT_HORIZONTAL } from '../../support/sidebar';

const SHOT_ID = '6003-alerts-1-drag-max-y-horizontal';

describe('alerts / alerts-6003 drag max Y horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('Alerts', SHOT_ID);
  });

  it('alerts-6003-drag-max-y-horizontal: Recent can take max; list may shrink', () => {
    visitAlerts({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
      recentExpanded: true,
    });

    cy.get(SEL_ALERTS.recentExpanded).should('exist');

    cy.get(SEL_ALERTS.list).then(($list) => {
      const listBefore = $list[0].getBoundingClientRect().height;
      expect(listBefore, 'list has height before drag').to.be.greaterThan(40);

      // Drag header up (negative dy) grows Recent toward the toolbar.
      dragRecentHeader(-720, 28);

      cy.get(SEL_ALERTS.recentWidget).should(($recent) => {
        const recentH = $recent[0].getBoundingClientRect().height;
        expect(recentH, 'Recent grew toward max').to.be.greaterThan(listBefore);
      });
      cy.get(SEL_ALERTS.list).should(($after) => {
        const listAfter = $after[0].getBoundingClientRect().height;
        expect(listAfter, 'list shrinks when Recent takes max').to.be.lessThan(
          listBefore * 0.5,
        );
        // No former 4rem list floor: max drag may leave list under 4rem.
        expect(listAfter, 'list may go under former 4rem floor').to.be.lessThan(
          4 * 16 + 8,
        );
      });
    });
  });
});
