// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * shell-5018 — change section chart type; host mounts.
 */

import { visitShellHome } from '../../support/shell';
import { setSectionChartType } from '../../support/center-sections';

describe('shell / shell-5018 section chart type', () => {
  it('changes RSI section to Bollinger and mounts host', () => {
    visitShellHome();
    cy.get('select[aria-label="Chart type for section 3"]').should(
      'have.value',
      'rsi',
    );
    cy.get('app-rsi-chart').should('exist');
    setSectionChartType('3', 'bollinger');
    cy.get('app-bollinger-chart', { timeout: 15_000 }).should('exist');
    cy.get('select[aria-label="Chart type for section 3"]').should(
      'have.value',
      'bollinger',
    );
  });
});
