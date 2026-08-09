// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * alerts-6006 — collapsed Recent docks flush to the Alerts panel bottom.
 */

import {
  SEL_ALERTS,
  clickRecentHeader,
  visitAlerts,
} from '../../support/alerts';
import { VIEWPORT_HORIZONTAL } from '../../support/sidebar';

const SHOT_ID = '6006-alerts-1-collapsed-docks-bottom-horizontal';
const BOTTOM_TOL_PX = 2;

describe('alerts / alerts-6006 collapsed docks bottom horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('Alerts', SHOT_ID);
  });

  it('alerts-6006-collapsed-docks-bottom-horizontal: Recent flush to panel bottom', () => {
    visitAlerts({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
      recentExpanded: true,
    });

    cy.get(SEL_ALERTS.recentExpanded).should('exist');
    clickRecentHeader();
    cy.get(SEL_ALERTS.recentCollapsed).should('exist');

    cy.get(SEL_ALERTS.recentHeader).should('be.visible');
    cy.get('.widgetbar-widgetbody--alerts').should(($body) => {
      const bodyBottom = $body[0].getBoundingClientRect().bottom;
      const head = $body[0].querySelector(
        SEL_ALERTS.recentHeader,
      ) as HTMLElement | null;
      expect(head, 'Recent header in alerts body').to.not.eq(null);
      const headBottom = head!.getBoundingClientRect().bottom;
      expect(
        bodyBottom - headBottom,
        'collapsed Recent flush to Alerts panel bottom',
      ).to.be.at.most(BOTTOM_TOL_PX);
      expect(headBottom, 'Recent not past panel bottom').to.be.at.most(
        bodyBottom + BOTTOM_TOL_PX,
      );
    });
  });
});
