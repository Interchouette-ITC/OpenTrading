// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * info-1022 — detail header shows symbol/exchange after load.
 */

import {
  SEL,
  VIEWPORT_HORIZONTAL,
  assertInfoExpandedHealth,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '1022-info-1-header-symbol-horizontal';

describe('sidebar / information / info-1022 header symbol horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('Info', SHOT_ID);
  });

  it('info-1022-header-symbol-horizontal: symbol and exchange present', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertInfoExpandedHealth();

    cy.get(`${SEL.detail} .detail__symbol`, { timeout: 20_000 })
      .should('be.visible')
      .and(($el) => {
        expect($el.text().trim().length, 'symbol text').to.be.greaterThan(0);
      });
    cy.get(
      `${SEL.detail} .detail__exchange, ${SEL.detail} .detail__exchange--link`,
    )
      .first()
      .should('exist')
      .and(($el) => {
        expect($el.text().trim().length, 'exchange text').to.be.greaterThan(0);
      });

    cy.screenshotUi('Info', SHOT_ID);
  });
});
