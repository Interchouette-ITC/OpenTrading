// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * alerts-6001 — Alerts tab open: list/empty visible; Recent ~2.5rem section chrome.
 */

import {
  SEL_ALERTS,
  visitAlerts,
} from '../../support/alerts';
import { VIEWPORT_HORIZONTAL } from '../../support/sidebar';

const SHOT_ID = '6001-alerts-1-load-chrome-horizontal';
const SECTION_HEADER_REM = 2.5;
const REM_PX = 16;
const HEADER_TOL_PX = 4;

describe('alerts / alerts-6001 load chrome horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('Alerts', SHOT_ID);
  });

  it('alerts-6001-load-chrome-horizontal: list + Recent section chrome', () => {
    visitAlerts({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
      seedHistory: true,
      withAlertCard: true,
      recentExpanded: true,
    });

    cy.get(SEL_ALERTS.panel).should('be.visible');
    cy.get(SEL_ALERTS.list).should('be.visible');
    cy.get(SEL_ALERTS.item).should('be.visible');
    cy.get(SEL_ALERTS.audioLockedBanner).should('not.exist');

    cy.get(SEL_ALERTS.recentHeader)
      .should('be.visible')
      .and(($el) => {
        const h = $el[0].getBoundingClientRect().height;
        expect(h, 'Recent section-header height').to.be.closeTo(
          SECTION_HEADER_REM * REM_PX,
          HEADER_TOL_PX,
        );
      });
    cy.get(SEL_ALERTS.recentHeader)
      .find('.alert-panel__recent-title')
      .should('be.visible')
      .and('contain.text', 'Recent');
  });
});
