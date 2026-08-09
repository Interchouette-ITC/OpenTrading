// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * info-1002 — load: expanded Information body health (vertical).
 * #1 all PERFORMANCE labels+% visible; #2 content-fit max, docked bottom.
 */

import {
  VIEWPORT_VERTICAL,
  assertInfoExpandedHealth,
  assertInfoFitsContentDockedBottom,
  assertInfoPerformanceAllVisible,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_LOAD = '1002-info-1-load-vertical';
const SHOT_FIT = '1002-info-2-content-fit-vertical';

describe('sidebar / information / info-1002 load vertical', () => {
  it('info-1002-load-vertical: expanded body health; all PERFORMANCE labels+% visible', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_VERTICAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertInfoExpandedHealth();
    assertInfoPerformanceAllVisible();
    cy.screenshotUi('Info', SHOT_LOAD);
  });

  it('info-1002-content-fit-vertical: Info content-fit max; docked to sidebar bottom', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_VERTICAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertInfoFitsContentDockedBottom();
    cy.screenshotUi('Info', SHOT_FIT);
  });
});
