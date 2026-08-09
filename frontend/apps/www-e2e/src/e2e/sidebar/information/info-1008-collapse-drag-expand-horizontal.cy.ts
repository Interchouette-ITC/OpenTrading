// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * info-1008 — collapse → drag to bottom → expand at fixed min (horizontal).
 */

import {
  SEL,
  VIEWPORT_HORIZONTAL,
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

const SHOT_ID = '1008-info-1-collapse-drag-expand-horizontal';

describe('sidebar / information / info-1008 collapse-drag-expand horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('Info', SHOT_ID);
  });

  it('info-1008-collapse-drag-expand-horizontal: expand at bottom → fixed min', () => {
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
      dragInfoHeader(800);
      assertInfoCollapsedAtPageBottom();
      clickInfoHeader();
      assertInfoDraggedToBottomMin();
    });
    cy.screenshotUi('Info', SHOT_ID);
  });
});
