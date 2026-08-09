// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * info-1007 — collapse Information in place (vertical).
 */

import {
  SEL,
  VIEWPORT_VERTICAL,
  assertInfoCollapsedInPlace,
  clickInfoHeader,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '1007-info-2-collapse-vertical';

describe('sidebar / information / info-1007 collapse vertical', () => {
  afterEach(() => {
    cy.screenshotUi('Info', SHOT_ID);
  });

  it('info-1007-collapse-vertical: header Y unchanged on collapse', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_VERTICAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    cy.get(SEL.detailHeader).should('be.visible');
    cy.get(SEL.stats).should('be.visible');
    otSidebarDump().then((before) => {
      const top = before.infoTop ?? 0;
      clickInfoHeader();
      assertInfoCollapsedInPlace(top);
    });
    cy.screenshotUi('Info', SHOT_ID);
  });
});
