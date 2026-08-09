// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * alerts-6002 — collapse/expand Recent; closed docks at bottom; re-expand restores Y.
 */

import {
  SEL_ALERTS,
  clickRecentHeader,
  visitAlerts,
} from '../../support/alerts';
import { VIEWPORT_HORIZONTAL } from '../../support/sidebar';

const SHOT_ID = '6002-alerts-1-collapse-expand-in-place-horizontal';
const Y_TOL_PX = 4;

describe('alerts / alerts-6002 collapse expand in place horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('Alerts', SHOT_ID);
  });

  it('alerts-6002-collapse-expand-in-place-horizontal: header Y stable', () => {
    visitAlerts({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
      recentExpanded: true,
    });

    cy.get(SEL_ALERTS.recentExpanded).should('exist');
    cy.get(SEL_ALERTS.history).should('be.visible');

    cy.get(SEL_ALERTS.recentHeader).then(($head) => {
      const y0 = $head[0].getBoundingClientRect().top;

      clickRecentHeader();
      cy.get(SEL_ALERTS.recentCollapsed).should('exist');
      cy.get(SEL_ALERTS.history).should('not.exist');
      // Bottom-docked Recent: collapse shrinks the slot toward the footer.
      // Re-expand must restore the header to the same Y (in-place cycle).
      clickRecentHeader();
      cy.get(SEL_ALERTS.recentExpanded).should('exist');
      cy.get(SEL_ALERTS.history).should('be.visible');
      cy.get(SEL_ALERTS.recentHeader).should(($after) => {
        expect(
          $after[0].getBoundingClientRect().top,
          'header Y after expand cycle',
        ).to.be.closeTo(y0, Y_TOL_PX);
      });
    });
  });
});
