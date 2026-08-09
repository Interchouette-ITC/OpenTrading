// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2022 — collapsed Info climb is capped at content-fit Y max (vertical).
 * Close Info → drag to bottom → open OB → climb Info (OB stays) → drag to top:
 * stops at content-fit max, OB keeps its body (no walls fold) → drag Info to
 * bottom → full OB. OB header Y stable throughout.
 */

import {
  VIEWPORT_VERTICAL,
  assertCollapsedInfoClimbOverOpenOb,
  assertInfoCollapsedAtPageBottom,
  assertOrderBookExpandedHealth,
  assertOrderBookHeaderYStable,
  assertOrderBookLayoutSettled,
  assertOrderBookPaintNotClipped,
  SEL,
  assertWatchlistFiveAssetsVisible,
  assertYSamplesStable,
  clickObHeader,
  dragInfoHeader,
  dragInfoHeaderSampled,
  ensureInfoCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID = '2022-ob-1-info-drag-walls-fold-collapsed-start-vertical';
const INFO_DRAG_DOWN_PX = 1600;
const INFO_DRAG_UP_PX = -VIEWPORT_VERTICAL.height;

/** Information chrome never climbs above its content-fit Y max. */
function assertInfoAtOrBelowContentFitYMax(): void {
  otSidebarDump().then((d) => {
    const contentFit = d.infoLayout?.contentFitRem ?? 0;
    expect(contentFit, 'contentFitRem').to.be.greaterThan(2.5);
    cy.get('.widgetbar-page--resizable').then(($page) => {
      const maxTop = $page[0].getBoundingClientRect().bottom - contentFit * 16;
      expect(
        d.infoTop ?? 0,
        'Info chrome at or below content-fit Y max',
      ).to.be.at.least(maxTop - 8);
    });
  });
}

describe('sidebar / order-book / ob-2022 info drag walls fold collapsed start vertical', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2022-info-drag-walls-fold-collapsed-start-vertical: capped at content-fit max, then full; OB Y stable', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_VERTICAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    ensureInfoCollapsed();
    dragInfoHeader(INFO_DRAG_DOWN_PX);
    assertInfoCollapsedAtPageBottom();

    clickObHeader();
    waitOrderBookReady();
    assertOrderBookExpandedHealth();

    otSidebarDump().then((afterOpen) => {
      const obY = afterOpen.obTop ?? 0;
      const infoTopBefore = afterOpen.infoTop ?? 0;
      expect(obY, 'OB header Y after open').to.be.greaterThan(0);

      assertCollapsedInfoClimbOverOpenOb({
        infoTopBeforePx: infoTopBefore,
        obTopPx: obY,
      });

      // Info is capped at its content-fit Y max: a full-viewport drag-up
      // must stop there, keep the book body and never fold it to walls.
      dragInfoHeaderSampled(INFO_DRAG_UP_PX, 24).then(({ obTops }) => {
        assertYSamplesStable(
          obTops,
          Math.round(obY),
          4,
          'OB top during Info drag-up',
        );
      });
      assertOrderBookLayoutSettled();
      assertInfoAtOrBelowContentFitYMax();
      assertOrderBookPaintNotClipped();
      cy.get(SEL.orderbookMid).should('be.visible');
      assertOrderBookHeaderYStable(obY);

      dragInfoHeaderSampled(INFO_DRAG_DOWN_PX, 16).then(({ obTops }) => {
        assertYSamplesStable(
          obTops,
          Math.round(obY),
          4,
          'OB top during Info drag-down restore',
        );
      });
      assertOrderBookLayoutSettled();
      assertOrderBookExpandedHealth();
      assertOrderBookHeaderYStable(obY);
    });

    cy.screenshotUi('OB', SHOT_ID);
  });
});
