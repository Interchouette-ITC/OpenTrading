// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * info-1008 — collapse → drag to bottom → expand at fixed min (vertical).
 */

import {
  SEL,
  VIEWPORT_VERTICAL,
  assertInfoCollapsedAtPageBottom,
  assertInfoCollapsedInPlace,
  assertInfoDraggedToBottomMin,
  clickInfoHeader,
  dragInfoHeader,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '1008-info-2-collapse-drag-expand-vertical';

describe('sidebar / information / info-1008 collapse-drag-expand vertical', () => {
  afterEach(() => {
    cy.screenshotUi('Info', SHOT_ID);
  });

  it('info-1008-collapse-drag-expand-vertical: expand at bottom → fixed min', () => {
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
      dragInfoHeader(1600);
      assertInfoCollapsedAtPageBottom();
      clickInfoHeader();
      assertInfoDraggedToBottomMin();
    });
    cy.screenshotUi('Info', SHOT_ID);
  });
});
