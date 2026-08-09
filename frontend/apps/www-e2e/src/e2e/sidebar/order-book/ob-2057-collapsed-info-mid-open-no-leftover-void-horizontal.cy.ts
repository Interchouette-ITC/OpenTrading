// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2057 — basic: load → close Info → Info mid → open OB → full book visible.
 * `widgetbar-ob-leftover` must never replace the book body (no walls-only + void).
 */

import {
  VIEWPORT_HORIZONTAL,
  assertOrderBookExpandedHealth,
  assertOrderBookLayoutSettled,
  assertOrderBookLeftoverNotCoveringBook,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  ensureInfoCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID = '2057-ob-1-collapsed-info-mid-open-no-leftover-void-horizontal';
/**
 * Mid park under collapsed Info — enough for full book (asks + Mid + bids).
 * Also covers the short-mid walls+leftover void when open grows into mid.
 */
const INFO_MID_DOWN_PX = 22 * 16;

describe('sidebar / order-book / ob-2057 collapsed info mid open no leftover void horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2057-collapsed-info-mid-open-no-leftover-void-horizontal: mid open full book; leftover not above body', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    ensureInfoCollapsed();
    assertOrderBookLayoutSettled();

    dragInfoHeader(INFO_MID_DOWN_PX);
    assertOrderBookLayoutSettled();

    otSidebarDump().then((beforeOpen) => {
      expect(beforeOpen.detailExpanded, 'Info collapsed').to.eq(false);
      expect(
        (beforeOpen.infoTop ?? 0) - (beforeOpen.obBottom ?? 0),
        'mid under collapsed Information before open',
      ).to.be.greaterThan(120);

      clickObHeader();
      waitOrderBookReady();
      assertOrderBookLayoutSettled();
      assertOrderBookExpandedHealth();
      assertOrderBookLeftoverNotCoveringBook();

      otSidebarDump().then((afterOpen) => {
        expect(afterOpen.orderBookExpanded, 'OB expanded').to.eq(true);
        expect(afterOpen.detailExpanded, 'Info still collapsed').to.eq(false);
        expect(
          afterOpen.obLayout?.orderbookHeightRem ?? 0,
          'open taller than walls-only floor',
        ).to.be.greaterThan(6.5 + 1);
        expect(
          afterOpen.obHeight ?? 0,
          'full OB painted height',
        ).to.be.greaterThan(200);
        // Walls-only + leftover void is the forbidden failure mode.
        if ((afterOpen.obLeftoverRem ?? 0) > 1) {
          expect(
            afterOpen.obLayout?.orderbookHeightRem ?? 0,
            'leftover void cannot sit under walls-only open',
          ).to.be.greaterThan(6.5 + 1);
        }
      });

      cy.get('.order-book-panel__row--bid').first().should('be.visible');
      cy.get('[data-test-id="widgetbar-ob-leftover"]').then(($gap) => {
        if ($gap.length === 0) {
          return;
        }
        cy.get('.order-book-panel__row--bid')
          .first()
          .then(($bid) => {
            expect(
              $gap[0].getBoundingClientRect().top + 1,
              'leftover below bids, never above book body',
            ).to.be.at.least($bid[0].getBoundingClientRect().bottom - 2);
          });
      });
    });
  });

  it('ob-2057-collapsed-info-short-mid-open-fills-mid-no-void-horizontal: short mid fills height, leftover≈0', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    ensureInfoCollapsed();
    assertOrderBookLayoutSettled();

    // ~10rem mid — historically opened walls-only (6.5) + leftover void (~8–9rem).
    dragInfoHeader(10 * 16);
    assertOrderBookLayoutSettled();

    otSidebarDump().then((beforeOpen) => {
      const midPx = (beforeOpen.infoTop ?? 0) - (beforeOpen.obBottom ?? 0);
      expect(midPx, 'short mid under collapsed Info').to.be.greaterThan(80);
      expect(midPx, 'short mid not page-tall').to.be.lessThan(22 * 16);

      clickObHeader();
      assertOrderBookLayoutSettled();

      otSidebarDump().then((afterOpen) => {
        expect(afterOpen.orderBookExpanded, 'OB expanded').to.eq(true);
        expect(
          afterOpen.obLayout?.orderbookHeightRem ?? 0,
          'open fills mid (taller than walls-only)',
        ).to.be.greaterThan(6.5 + 1);
        expect(
          afterOpen.obLeftoverRem ?? 0,
          'no leftover void under walls-only open',
        ).to.be.lessThan(1.5);
      });

      cy.get('.order-book-panel__wall-label').should('be.visible');
    });
  });
});
