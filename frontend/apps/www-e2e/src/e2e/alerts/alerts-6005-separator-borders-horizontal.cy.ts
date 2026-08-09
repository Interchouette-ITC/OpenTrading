// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * alerts-6005 — transparent handle; alert card bottom border intact.
 */

import {
  SEL_ALERTS,
  visitAlerts,
} from '../../support/alerts';
import { VIEWPORT_HORIZONTAL } from '../../support/sidebar';

const SHOT_ID = '6005-alerts-1-separator-borders-horizontal';

describe('alerts / alerts-6005 separator borders horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('Alerts', SHOT_ID);
  });

  it('alerts-6005-separator-borders-horizontal: handle transparent; card border intact', () => {
    visitAlerts({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
      recentExpanded: true,
      withAlertCard: true,
    });

    cy.get(SEL_ALERTS.handle)
      .should('exist')
      .and(($handle) => {
        const el = $handle[0];
        const cs = getComputedStyle(el);
        expect(el.getBoundingClientRect().height, 'handle height 0').to.eq(0);
        expect(cs.backgroundColor, 'handle transparent').to.match(
          /^(transparent|rgba\(\s*0,\s*0,\s*0,\s*0\s*\))$/,
        );
      });

    cy.get(SEL_ALERTS.item)
      .last()
      .should('be.visible')
      .and(($item) => {
        const cs = getComputedStyle($item[0]);
        const border =
          parseFloat(cs.borderBottomWidth) || parseFloat(cs.borderWidth);
        expect(border, 'alert card bottom border').to.be.at.least(1);
        expect(cs.borderBottomStyle, 'border style').to.eq('solid');
      });
  });
});
