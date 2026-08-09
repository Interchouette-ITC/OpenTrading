// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * info-1004 — drag-min: Information to fixed min (horizontal).
 */

import {
  SEL,
  VIEWPORT_HORIZONTAL,
  assertInfoDraggedToBottomMin,
  dragInfoHeader,
  resetInfoBodyScroll,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '1004-info-1-drag-min-horizontal';

describe('sidebar / information / info-1004 drag-min horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('Info', SHOT_ID);
  });

  it('info-1004-drag-min-horizontal: header near page bottom at fixed min', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    resetInfoBodyScroll();
    cy.get(SEL.detailHeader).should('be.visible');
    cy.get(SEL.stats).should('be.visible');
    dragInfoHeader(520);
    assertInfoDraggedToBottomMin();
    cy.screenshotUi('Info', SHOT_ID);
  });
});
