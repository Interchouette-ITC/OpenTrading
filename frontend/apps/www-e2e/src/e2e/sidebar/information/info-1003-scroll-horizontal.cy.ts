// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * info-1003 — scroll: horizontal Information body to PERFORMANCE bottom.
 * Before scroll: 3M / 6M / 1Y exist and are not visible.
 * After scroll: 3M / 6M / 1Y are visible.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertInfoExpandedHealth,
  assertInfoPerformanceBelowFoldHidden,
  assertInfoPerformanceBelowFoldVisible,
  scrollInfoBodyToBottom,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '1003-info-1-scroll-horizontal';

describe('sidebar / information / info-1003 scroll horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('Info', SHOT_ID);
  });

  it('info-1003-scroll-horizontal: scroll reveals 3M/6M/1Y', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertInfoExpandedHealth();
    assertInfoPerformanceBelowFoldHidden();
    scrollInfoBodyToBottom();
    assertInfoPerformanceBelowFoldVisible();
    cy.screenshotUi('Info', SHOT_ID);
  });
});
