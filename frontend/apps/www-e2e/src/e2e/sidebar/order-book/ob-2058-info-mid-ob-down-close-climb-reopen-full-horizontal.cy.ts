// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2058 — basic: load → Info mid → note OB Y → drag OB down → open → close →
 * Info up → close Info → drag OB up to saved Y (below list, not list floor) →
 * open → full book visible; `widgetbar-ob-leftover` must not replace the body.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertOrderBookExpandedHealth,
  assertOrderBookLayoutSettled,
  assertOrderBookLeftoverNotCoveringBook,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  dragObHeader,
  ensureInfoCollapsed,
  ensureOrderBookCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookExpandedWalls,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID = '2058-ob-1-info-mid-ob-down-close-climb-reopen-full-horizontal';
/** Info mid — not page bottom. */
const INFO_MID_DOWN_PX = 16 * 16;
/** Park collapsed OB down toward Info (opens / consumes mid under the book). */
const OB_DOWN_PX = 10 * 16;
/** Info climb after OB close. */
const INFO_UP_PX = -(10 * 16);
/** Climb OB toward saved Y — short of list floor. */
const OB_UP_TOWARD_SAVED_PX = -(7 * 16);
/** After OB at saved Y: park collapsed Info down so mid can hold a full book. */
const INFO_COLLAPSED_MID_FOR_FULL_PX = 22 * 16;

describe('sidebar / order-book / ob-2058 info mid ob down close climb reopen full horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2058-info-mid-ob-down-close-climb-reopen-full-horizontal: reopen at saved Y paints full book', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    dragInfoHeader(INFO_MID_DOWN_PX);
    assertOrderBookLayoutSettled();

    otSidebarDump().then((atInfoMid) => {
      const savedObTop = atInfoMid.obTop ?? 0;
      expect(savedObTop, 'OB Y before OB drag').to.be.greaterThan(0);
      expect(
        (atInfoMid.infoTop ?? 0) - (atInfoMid.obBottom ?? 0),
        'mid under Information before OB drag',
      ).to.be.greaterThan(48);

      dragObHeader(OB_DOWN_PX);
      assertOrderBookLayoutSettled();

      otSidebarDump().then((afterObDown) => {
        expect(
          afterObDown.obTop ?? 0,
          'OB moved down from saved Y',
        ).to.be.greaterThan(savedObTop + 24);

        clickObHeader();
        waitOrderBookExpandedWalls();
        assertOrderBookLayoutSettled();

        ensureOrderBookCollapsed();
        assertOrderBookLayoutSettled();

        dragInfoHeader(INFO_UP_PX);
        assertOrderBookLayoutSettled();

        ensureInfoCollapsed();
        assertOrderBookLayoutSettled();

        dragObHeader(OB_UP_TOWARD_SAVED_PX);
        assertOrderBookLayoutSettled();

        otSidebarDump().then((atSavedY) => {
          const obTop = atSavedY.obTop ?? 0;
          expect(obTop, 'OB climbed toward saved Y').to.be.lessThan(
            (afterObDown.obTop ?? 0) - 16,
          );
          expect(
            obTop,
            'OB still below list (not list floor)',
          ).to.be.greaterThan(savedObTop - 8);
          expect(atSavedY.detailExpanded, 'Info collapsed').to.eq(false);

          dragInfoHeader(INFO_COLLAPSED_MID_FOR_FULL_PX);
          assertOrderBookLayoutSettled();

          otSidebarDump().then((beforeReopen) => {
            expect(
              beforeReopen.obTop ?? 0,
              'OB Y held at saved park',
            ).to.be.closeTo(obTop, 4);
            expect(
              (beforeReopen.infoTop ?? 0) - (beforeReopen.obBottom ?? 0),
              'mid under collapsed Info before reopen',
            ).to.be.greaterThan(200);

            clickObHeader();
            waitOrderBookReady();
            assertOrderBookLayoutSettled();
            assertOrderBookExpandedHealth();
            assertOrderBookLeftoverNotCoveringBook();

            otSidebarDump().then((afterReopen) => {
              expect(afterReopen.orderBookExpanded, 'OB expanded').to.eq(true);
              expect(afterReopen.detailExpanded, 'Info still collapsed').to.eq(
                false,
              );
              expect(
                afterReopen.obLayout?.orderbookHeightRem ?? 0,
                'reopen taller than walls-only',
              ).to.be.greaterThan(6.5 + 1);
              expect(
                afterReopen.obHeight ?? 0,
                'full OB painted height',
              ).to.be.greaterThan(200);
              if ((afterReopen.obLeftoverRem ?? 0) > 1) {
                expect(
                  afterReopen.obLayout?.orderbookHeightRem ?? 0,
                  'leftover void cannot sit under walls-only reopen',
                ).to.be.greaterThan(6.5 + 1);
              }
            });

            cy.get('.order-book-panel__row--bid').first().should('be.visible');
          });
        });
      });
    });
  });
});
