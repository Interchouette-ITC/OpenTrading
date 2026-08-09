// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * list-3008 — long list at floor: clip (not densify); height stays ≥6rem.
 * Scroll when the list-container overflows; otherwise assert below-fold rows.
 */

import {
  SEL,
  VIEWPORT_HORIZONTAL,
  assertInfoDraggedToBottomMin,
  assertWatchlistFiveAssetsVisible,
  assertWatchlistFloorHeight,
  assertWatchlistTwoAssetsVisible,
  dragInfoHeader,
  dragObHeaderToListFloor,
  ensureOrderBookCollapsed,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '3008-list-1-long-list-floor-scroll-horizontal';
const INFO_DRAG_DOWN_PX = 520;
const LIST_SCROLL = `${SEL.watchlist} .watchlist__list-container`;

describe('sidebar / list / list-3008 long list floor scroll horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('List', SHOT_ID);
  });

  it('list-3008-long-list-floor-scroll-horizontal: clip keeps floor', () => {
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
    dragObHeaderToListFloor();
    assertWatchlistTwoAssetsVisible();
    assertWatchlistFloorHeight();

    cy.get(SEL.watchlistRow).should('have.length', 5);

    cy.get(LIST_SCROLL).then(($c) => {
      const el = $c[0] as HTMLElement;
      if (el.scrollHeight > el.clientHeight + 2) {
        el.scrollTop = el.scrollHeight;
      }
    });

    cy.window().should((win) => {
      const wl = win.document.querySelector(
        SEL.watchlist,
      ) as HTMLElement | null;
      expect(wl, 'watchlist').to.not.eq(null);
      const clip = wl!.getBoundingClientRect();
      const rows = [
        ...win.document.querySelectorAll(SEL.watchlistRow),
      ] as HTMLElement[];
      expect(rows.length, '5 rows remain in DOM').to.eq(5);
      const belowFold = rows.filter((row) => {
        const box = row.getBoundingClientRect();
        return box.height > 0 && box.top >= clip.bottom - 1;
      });
      const inClip = rows.filter((row) => {
        const box = row.getBoundingClientRect();
        return (
          box.height > 0 &&
          box.bottom > clip.top + 1 &&
          box.top < clip.bottom - 1
        );
      });
      expect(inClip.length, 'few rows in clip at floor').to.be.at.most(3);
      expect(
        belowFold.length + inClip.length,
        'rows accounted as in-clip or below-fold',
      ).to.be.at.least(4);
    });
    assertWatchlistFloorHeight();

    cy.screenshotUi('List', SHOT_ID);
  });
});
