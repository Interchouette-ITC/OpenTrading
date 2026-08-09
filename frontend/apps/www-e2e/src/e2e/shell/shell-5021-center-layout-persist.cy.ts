// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * shell-5021 — center layout chart types persist across reload.
 */

import { visitShellHome } from '../../support/shell';
import {
  readCenterLayout,
  setSectionChartType,
} from '../../support/center-sections';

describe('shell / shell-5021 center layout persist', () => {
  it('keeps bollinger chart type after reload', () => {
    visitShellHome();
    setSectionChartType('3', 'bollinger');
    cy.window().should((win) => {
      const layout = readCenterLayout(win);
      expect(
        layout.sections.some((s) => s.chartType === 'bollinger'),
        'bollinger stored',
      ).to.eq(true);
    });
    cy.reload();
    cy.closeDisclaimer();
    cy.get('select[aria-label="Chart type for section 3"]', {
      timeout: 20_000,
    }).should('have.value', 'bollinger');
    cy.get('app-bollinger-chart').should('exist');
  });
});
