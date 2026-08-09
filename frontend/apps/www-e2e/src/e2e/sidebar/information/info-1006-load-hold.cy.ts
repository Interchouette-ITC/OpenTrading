// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * info-1006 — delayed ticker: after data, matches info-1001 (horizontal fold) /
 * info-1002 (vertical all visible). Loading screenshot then loaded via afterEach.
 */

import {
  VIEWPORT_HORIZONTAL,
  VIEWPORT_VERTICAL,
  assertInfoExpandedHealth,
  assertInfoLoadingAtRemMax,
  assertInfoLoadingBlock,
  assertInfoPerformanceAllVisible,
  assertInfoPerformanceBelowFoldHidden,
  assertOrderBookTouchingInfo,
  interceptSlowDetailTicker,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

/** Twin stems (`{stem}.pw.png` ↔ `Info/{stem}.cy.png`). */
const SHOT_LOADING_H = '1006-info-1-loading-horizontal';
const SHOT_LOADED_H = '1006-info-2-loaded-horizontal';
const SHOT_LOADING_V = '1006-info-3-loading-vertical';
const SHOT_LOADED_V = '1006-info-4-loaded-vertical';

describe('sidebar / information / info-1006 load hold horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('Info', SHOT_LOADED_H);
  });

  it('info-1006-horizontal: loading then info-1001 fold', () => {
    interceptSlowDetailTicker();
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    assertInfoLoadingBlock();
    assertInfoLoadingAtRemMax();
    cy.screenshotUi('Info', SHOT_LOADING_H);

    cy.wait('@slowDetailTicker', { timeout: 30_000 });
    waitInfoPaintSettled();
    assertInfoExpandedHealth();
    assertOrderBookTouchingInfo();
    assertInfoPerformanceBelowFoldHidden();
  });
});

describe('sidebar / information / info-1006 load hold vertical', () => {
  afterEach(() => {
    cy.screenshotUi('Info', SHOT_LOADED_V);
  });

  it('info-1006-vertical: loading then all PERFORMANCE visible', () => {
    interceptSlowDetailTicker();
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_VERTICAL,
    });
    waitAppUiReady();
    assertInfoLoadingBlock();
    assertInfoLoadingAtRemMax();
    cy.screenshotUi('Info', SHOT_LOADING_V);

    cy.wait('@slowDetailTicker', { timeout: 30_000 });
    waitInfoPaintSettled();
    assertInfoExpandedHealth();
    assertInfoPerformanceAllVisible();
  });
});
