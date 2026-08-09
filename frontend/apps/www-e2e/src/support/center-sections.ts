// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** Center section chrome helpers for shell-5018+. */

export const CENTER_LAYOUT_KEY = 'open-trading.center-sections.layout';

/** Clicks topbar Add section. */
export function clickAddSection(): void {
  cy.get('button[aria-label="Add section"]').should('be.visible').click();
}

/** Selects a chart type for a section id (e.g. "3" → bollinger). */
export function setSectionChartType(
  sectionId: string,
  chartType: string,
): void {
  cy.get(`select[aria-label="Chart type for section ${sectionId}"]`)
    .should('exist')
    .select(chartType, { force: true });
  cy.get(`select[aria-label="Chart type for section ${sectionId}"]`).should(
    'have.value',
    chartType,
  );
}

/** Removes a section by id. */
export function removeSection(sectionId: string): void {
  cy.get(`button[aria-label="Remove section ${sectionId}"]`)
    .should('exist')
    .click({ force: true });
}

/** Reads parsed center layout from localStorage. */
export function readCenterLayout(win: Window): {
  sections: Array<{ id: string; chartType: string; heightRatio: number }>;
  lastRemovedChartType?: string;
} {
  const raw = win.localStorage.getItem(CENTER_LAYOUT_KEY);
  expect(raw, CENTER_LAYOUT_KEY).to.be.a('string');
  return JSON.parse(raw as string) as {
    sections: Array<{ id: string; chartType: string; heightRatio: number }>;
    lastRemovedChartType?: string;
  };
}
