// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * list-3006 — default start: no intentional list-leftover (no grey void).
 */

import {
  VIEWPORT_HORIZONTAL,
  assertListLeftoverNearZero,
  assertWatchlistFiveAssetsVisible,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '3006-list-1-default-no-leftover-horizontal';

describe('sidebar / list / list-3006 default no leftover horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('List', SHOT_ID);
  });

  it('list-3006-default-no-leftover-horizontal: listLeftoverRem≈0', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();
    assertListLeftoverNearZero();

    cy.screenshotUi('List', SHOT_ID);
  });
});
