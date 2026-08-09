// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * alerts-6007 — drag opened Recent down; slot floors at header + 75/16 body.
 */

import {
  SEL_ALERTS,
  dragRecentHeader,
  visitAlerts,
} from '../../support/alerts';
import { VIEWPORT_HORIZONTAL } from '../../support/sidebar';

const SHOT_ID = '6007-alerts-1-slide-down-min-horizontal';
const REM_PX = 16;
const SECTION_HEADER_REM = 2.5;
const RECENT_MIN_BODY_PX = 75;
const RECENT_MIN_SLOT_PX = SECTION_HEADER_REM * REM_PX + RECENT_MIN_BODY_PX;

describe('alerts / alerts-6007 slide down min horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('Alerts', SHOT_ID);
  });

  it('alerts-6007-slide-down-min-horizontal: opened Recent slide-down keeps body floor', () => {
    visitAlerts({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
      recentExpanded: true,
    });

    cy.get(SEL_ALERTS.recentExpanded).should('exist');
    cy.get(SEL_ALERTS.history).should('be.visible');

    cy.get(SEL_ALERTS.recentWidget).then(($before) => {
      const h0 = $before[0].getBoundingClientRect().height;
      expect(h0, 'Recent starts above min slot').to.be.greaterThan(
        RECENT_MIN_SLOT_PX + 8,
      );

      dragRecentHeader(720, 28);

      cy.get(SEL_ALERTS.recentExpanded).should('exist');
      cy.get(SEL_ALERTS.history).should('be.visible');
      cy.get(SEL_ALERTS.recentCollapsed).should('not.exist');
      cy.get(SEL_ALERTS.recentWidget).should(($after) => {
        const h1 = $after[0].getBoundingClientRect().height;
        expect(h1, 'slide-down shrinks Recent').to.be.lessThan(h0 - 8);
        expect(h1, 'Recent slot ≥ header + 75px body').to.be.at.least(
          RECENT_MIN_SLOT_PX - 1,
        );
      });
      cy.get(SEL_ALERTS.history).should(($history) => {
        const bodyH = $history[0].getBoundingClientRect().height;
        expect(bodyH, 'Recent body ≥ 75px').to.be.at.least(
          RECENT_MIN_BODY_PX - 1,
        );
      });
    });
  });
});
