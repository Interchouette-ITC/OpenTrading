// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2031 — basic open-at-Info: expanded Info at bottom → collapsed OB dragged
 * to Info → open OB must paint walls-only (Offer/Demand + price × size), not
 * full book height. Same as ob-2029 but Information stays expanded.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertInfoDraggedToBottomMin,
  assertOrderBookLayoutSettled,
  assertOrderBookTouchingInfo,
  assertOrderBookWallsOnlyFolded,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  dragObHeaderToTouchInfo,
  ensureOrderBookCollapsed,
  SEL,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '2031-ob-1-open-walls-only-expanded-info-horizontal';
const INFO_DRAG_DOWN_PX = 520;

describe('sidebar / order-book / ob-2031 open walls only expanded info horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2031-open-walls-only-expanded-info-horizontal: walls only on open; not full OB', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    dragInfoHeader(INFO_DRAG_DOWN_PX);
    assertInfoDraggedToBottomMin();

    ensureOrderBookCollapsed();
    dragObHeaderToTouchInfo();
    assertOrderBookTouchingInfo();

    clickObHeader();
    assertOrderBookLayoutSettled();
    assertOrderBookWallsOnlyFolded();
    assertOrderBookTouchingInfo();
    assertWatchlistFiveAssetsVisible();

    cy.get(`${SEL.orderbookWalls} .order-book-panel__wall-value`)
      .should('have.length', 2)
      .each(($val) => {
        expect(
          ($val.text() || '').replace(/\s+/g, ' '),
          'wall price × size',
        ).to.match(/\d[\d\s.,]*\s*x\s*\d/);
      });

    cy.screenshotUi('OB', SHOT_ID);
  });
});
