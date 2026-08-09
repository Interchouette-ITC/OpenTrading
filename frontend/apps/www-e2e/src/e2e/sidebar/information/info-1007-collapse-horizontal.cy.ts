// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * info-1007 — collapse Information in place (horizontal).
 */

import {
  SEL,
  VIEWPORT_HORIZONTAL,
  assertInfoCollapsedInPlace,
  clickInfoHeader,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '1007-info-1-collapse-horizontal';

describe('sidebar / information / info-1007 collapse horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('Info', SHOT_ID);
  });

  it('info-1007-collapse-horizontal: header Y unchanged on collapse', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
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
