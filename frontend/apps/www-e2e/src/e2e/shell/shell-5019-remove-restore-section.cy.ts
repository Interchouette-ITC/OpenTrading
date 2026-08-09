// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * shell-5019 — remove section; add restores last-removed type.
 */

import { visitShellHome } from '../../support/shell';
import {
  clickAddSection,
  readCenterLayout,
  removeSection,
} from '../../support/center-sections';

describe('shell / shell-5019 remove and restore section', () => {
  it('removes a pane then add restores lastRemovedChartType', () => {
    visitShellHome();
    cy.get('.center-sections__pane')
      .its('length')
      .then((before) => {
        removeSection('3');
        cy.get('.center-sections__pane').should('have.length', before - 1);
        cy.window().should((win) => {
          const layout = readCenterLayout(win);
          expect(layout.lastRemovedChartType, 'lastRemovedChartType').to.eq(
            'rsi',
          );
        });
        clickAddSection();
        cy.get('.center-sections__pane').should('have.length', before);
        cy.window().should((win) => {
          const layout = readCenterLayout(win);
          const last = layout.sections[layout.sections.length - 1];
          expect(last?.chartType, 'restored chart type').to.eq('rsi');
        });
      });
  });
});
