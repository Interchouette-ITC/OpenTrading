// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * info-1005 — drag-min: Information to fixed min (vertical).
 */

import {
  SEL,
  VIEWPORT_VERTICAL,
  assertInfoDraggedToBottomMin,
  dragInfoHeader,
  resetInfoBodyScroll,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '1005-info-1-drag-min-vertical';

describe('sidebar / information / info-1005 drag-min vertical', () => {
  afterEach(() => {
    cy.screenshotUi('Info', SHOT_ID);
  });

  it('info-1005-drag-min-vertical: header near page bottom; no content split', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_VERTICAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    resetInfoBodyScroll();
    cy.get(SEL.detailHeader).should('be.visible');
    cy.get(SEL.stats).should('be.visible');
    dragInfoHeader(1600);
    assertInfoDraggedToBottomMin();
    cy.screenshotUi('Info', SHOT_ID);
  });
});
