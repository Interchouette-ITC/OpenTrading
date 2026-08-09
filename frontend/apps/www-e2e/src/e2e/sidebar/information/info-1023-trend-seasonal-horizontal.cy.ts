// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * info-1023 — trend and seasonal panels after PERFORMANCE load.
 */

import {
  SEL,
  VIEWPORT_HORIZONTAL,
  assertInfoExpandedHealth,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '1023-info-1-trend-seasonal-horizontal';

describe('sidebar / information / info-1023 trend seasonal horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('Info', SHOT_ID);
  });

  it('info-1023-trend-seasonal-horizontal: trend then yearly seasonal', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertInfoExpandedHealth();

    cy.get(`${SEL.performance}`).should('exist');
    cy.get(
      `${SEL.detail} .trend-chart__svg, ${SEL.detail} .seasonal-chart__svg`,
    ).should('exist');

    cy.contains('.detail__chart-tab', /Yearly/i)
      .should('exist')
      .click({ force: true });
    cy.get(
      `${SEL.detail} .seasonal-chart__svg, ${SEL.detail} .seasonal-chart__error`,
      {
        timeout: 20_000,
      },
    ).should('exist');

    cy.screenshotUi('Info', SHOT_ID);
  });
});
