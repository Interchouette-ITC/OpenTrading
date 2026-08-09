// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * alerts-6008 — New alert form occupies the Alerts body; list/Recent hidden.
 */

import { SEL_ALERTS, visitAlerts } from '../../support/alerts';
import { VIEWPORT_HORIZONTAL } from '../../support/sidebar';

const SHOT_ID = '6008-alerts-1-form-hides-list-horizontal';

describe('alerts / alerts-6008 form hides list horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('Alerts', SHOT_ID);
  });

  it('alerts-6008-form-hides-list-horizontal: form fills body; list and Recent gone', () => {
    visitAlerts({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
      recentExpanded: true,
    });

    cy.get(SEL_ALERTS.item).should('be.visible');
    cy.get(SEL_ALERTS.recentHeader).should('be.visible');

    cy.get(SEL_ALERTS.newAlertBtn).should('be.visible').click();

    cy.get(SEL_ALERTS.form).should('be.visible');
    cy.get(SEL_ALERTS.item).should('not.exist');
    cy.get(SEL_ALERTS.list).should('not.exist');
    cy.get(SEL_ALERTS.recentHeader).should('not.exist');
    cy.get(SEL_ALERTS.recentWidget).should('not.exist');
    cy.get(SEL_ALERTS.form).should(($form) => {
      const formH = $form[0].getBoundingClientRect().height;
      const panelH = $form[0]
        .closest('.alert-panel')
        ?.getBoundingClientRect().height;
      expect(panelH, 'panel height').to.be.greaterThan(120);
      expect(formH, 'form uses remaining panel body').to.be.greaterThan(
        (panelH ?? 0) * 0.45,
      );
    });

    cy.get(SEL_ALERTS.formCancel).should('be.visible').click();
    cy.get(SEL_ALERTS.form).should('not.exist');
    cy.get(SEL_ALERTS.item).should('be.visible');
    cy.get(SEL_ALERTS.recentHeader).should('be.visible');
  });
});
