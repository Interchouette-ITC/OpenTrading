// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2035 — collapsed Info → bottom → open OB → OB to Info → OB to list floor
 * → Info climb into OB Y must stay flush (no chart-bg mid void splitting the book).
 */

import {
  VIEWPORT_HORIZONTAL,
  assertInfoCollapsedAtPageBottom,
  assertOrderBookExpandedHealth,
  assertOrderBookLayoutSettled,
  assertOrderBookTouchingInfo,
  assertWatchlistFiveAssetsVisible,
  assertWatchlistTwoAssetsVisible,
  assertYSamplesStable,
  clickObHeader,
  dragInfoHeader,
  dragInfoHeaderSampled,
  dragObHeaderToListFloor,
  dragObHeaderToTouchInfo,
  ensureInfoCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID = '2035-ob-1-info-climb-no-mid-void-horizontal';
const INFO_DRAG_DOWN_PX = 800;

describe('sidebar / order-book / ob-2035 info climb no mid void horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2035-info-climb-no-mid-void-horizontal: Info climb into OB stays flush; no mid void', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    ensureInfoCollapsed();
    dragInfoHeader(INFO_DRAG_DOWN_PX);
    assertInfoCollapsedAtPageBottom();

    clickObHeader();
    waitOrderBookReady();
    dragObHeaderToTouchInfo();
    assertOrderBookTouchingInfo();

    dragObHeaderToListFloor();
    assertOrderBookExpandedHealth();
    assertWatchlistTwoAssetsVisible();

    otSidebarDump().then((before) => {
      const obTop = before.obTop ?? 0;
      const infoTop = before.infoTop ?? 0;
      const climbPx = Math.max(80, Math.round((infoTop - obTop) / 2));
      expect(climbPx, 'room to climb Info into OB Y').to.be.greaterThan(64);

      dragInfoHeaderSampled(-climbPx, 24).then(({ infoTops, obTops }) => {
        assertYSamplesStable(
          obTops,
          Math.round(obTop),
          4,
          'OB top during Info climb',
        );
        expect(
          infoTops[infoTops.length - 1] ?? 0,
          'Info chrome climbed mid-gesture',
        ).to.be.lessThan(infoTop - 40);
        assertOrderBookLayoutSettled();

        otSidebarDump().then((after) => {
          expect(
            after.obTop ?? 0,
            'OB header Y stable after Info climb',
          ).to.be.closeTo(obTop, 4);
          expect(
            after.infoTop ?? 0,
            'Info chrome climbed into OB Y',
          ).to.be.lessThan(infoTop - 40);
          expect(
            after.obLeftoverRem ?? 0,
            'no ob-leftover rem parked between OB and Info',
          ).to.be.lessThan(1);
          expect(
            after.obHeight ?? 0,
            'OB still has painted body',
          ).to.be.greaterThan(80);
        });

        cy.window().should((win) => {
          const mid = win.document.querySelector(
            '[data-test-id="widgetbar-ob-leftover"]',
          ) as HTMLElement | null;
          const handle = win.document.querySelector(
            '.widgetbar-section-detail > .widgetbar-widgethandle',
          ) as HTMLElement | null;
          const dump = JSON.parse(
            (
              win as Window & { __otSidebar: { dump: () => string } }
            ).__otSidebar.dump(),
          ) as { infoTop?: number; obBottom?: number };
          expect(mid, 'ob leftover node').to.not.eq(null);
          expect(
            mid!.getBoundingClientRect().height,
            'painted ob leftover must not split the book',
          ).to.be.lessThan(8);
          expect(
            (dump.infoTop ?? 0) -
              (dump.obBottom ?? 0) -
              (handle?.getBoundingClientRect().height ?? 0),
            'Info flush under OB (excluding handle)',
          ).to.be.lessThan(8);
        });

        cy.get('.order-book-panel__walls').should('be.visible');
        assertWatchlistTwoAssetsVisible();
      });
    });
  });
});
