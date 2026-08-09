// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * alerts-6004 — Recent click toggles; drag does not toggle.
 */

import {
  SEL_ALERTS,
  clickRecentHeader,
  dragRecentHeader,
  visitAlerts,
} from '../../support/alerts';
import { VIEWPORT_HORIZONTAL } from '../../support/sidebar';

const SHOT_ID = '6004-alerts-1-click-vs-drag-horizontal';

describe('alerts / alerts-6004 click vs drag horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('Alerts', SHOT_ID);
  });

  it('alerts-6004-click-vs-drag-horizontal: click toggles; drag resizes only', () => {
    visitAlerts({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
      recentExpanded: true,
    });

    cy.get(SEL_ALERTS.recentExpanded).should('exist');
    cy.get(SEL_ALERTS.history).should('be.visible');

    clickRecentHeader();
    cy.get(SEL_ALERTS.recentCollapsed).should('exist');
    cy.get(SEL_ALERTS.history).should('not.exist');

    clickRecentHeader();
    cy.get(SEL_ALERTS.recentExpanded).should('exist');
    cy.get(SEL_ALERTS.history).should('be.visible');

    cy.get(SEL_ALERTS.recentWidget).then(($before) => {
      const h0 = $before[0].getBoundingClientRect().height;

      dragRecentHeader(-160);
      cy.get(SEL_ALERTS.recentExpanded).should('exist');
      cy.get(SEL_ALERTS.history).should('be.visible');
      cy.get(SEL_ALERTS.recentWidget).should(($after) => {
        const h1 = $after[0].getBoundingClientRect().height;
        expect(Math.abs(h1 - h0), 'drag changes Recent height').to.be.greaterThan(
          24,
        );
      });
    });
  });
});
