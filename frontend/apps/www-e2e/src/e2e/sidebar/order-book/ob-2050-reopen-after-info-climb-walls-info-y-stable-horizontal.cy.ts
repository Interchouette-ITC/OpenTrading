// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2050 — load → Info bottom → OB up max → open → close → Info up max →
 * note Info Y → OB down → open → walls-only (Offer+Demand) visible; Info Y
 * unchanged (open must grow up to minimum, never invent into Info) → Info
 * down → Info up → walls-only still visible.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertOrderBookLayoutSettled,
  assertOrderBookWallsOnlyFolded,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  dragObHeader,
  dragObHeaderToListFloor,
  ensureOrderBookCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookExpandedWalls,
} from '../../../support/sidebar';

const SHOT_ID =
  '2050-ob-1-reopen-after-info-climb-walls-info-y-stable-horizontal';
/** Pixel-tight: reopen must not nudge Info Y. */
const INFO_Y_TOL_PX = 1;
/** Dock Information chrome to the page bottom. */
const INFO_TO_BOTTOM_PX = 800;
/** Extra Info climb past painted mid (content-fit caps the real travel). */
const INFO_UP_MAX_EXTRA_PX = 250;
/** OB drag-down after Info max climb (park toward Info / release climb). */
const OB_DRAG_DOWN_PX = 16 * 16;
/** After walls reopen: Info down then up must leave walls-only painted. */
const INFO_AFTER_OPEN_DOWN_PX = 10 * 16;
const INFO_AFTER_OPEN_UP_PX = -(10 * 16);

describe('sidebar / order-book / ob-2050 reopen after info climb walls info y stable horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2050-reopen-after-info-climb-walls-info-y-stable-horizontal: reopen walls; Info Y stable; Info down/up keeps walls', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    dragInfoHeader(INFO_TO_BOTTOM_PX);
    assertOrderBookLayoutSettled();

    dragObHeaderToListFloor();
    assertOrderBookLayoutSettled();

    clickObHeader();
    waitOrderBookExpandedWalls();
    assertOrderBookLayoutSettled();

    ensureOrderBookCollapsed();
    assertOrderBookLayoutSettled();

    otSidebarDump().then((afterClose) => {
      const gapPx = (afterClose.infoTop ?? 0) - (afterClose.obBottom ?? 0);
      expect(gapPx, 'mid under Information after close').to.be.greaterThan(48);

      dragInfoHeader(-(gapPx + INFO_UP_MAX_EXTRA_PX));
      assertOrderBookLayoutSettled();

      otSidebarDump().then((afterInfoUp) => {
        const infoTopNoted = afterInfoUp.infoTop ?? 0;
        const infoBottomNoted = afterInfoUp.infoBottom ?? 0;
        expect(infoTopNoted, 'Info Y after max climb').to.be.greaterThan(0);
        expect(
          infoTopNoted,
          'Info climb raised chrome toward OB',
        ).to.be.lessThan((afterClose.infoTop ?? 0) - 24);

        dragObHeader(OB_DRAG_DOWN_PX);
        assertOrderBookLayoutSettled();

        otSidebarDump().then((afterObDown) => {
          expect(
            afterObDown.infoTop ?? 0,
            'OB drag-down must not move Info top',
          ).to.be.closeTo(infoTopNoted, INFO_Y_TOL_PX);
          expect(afterObDown.orderBookExpanded, 'OB still collapsed').to.eq(
            false,
          );

          clickObHeader();
          waitOrderBookExpandedWalls();
          assertOrderBookLayoutSettled();
          assertOrderBookWallsOnlyFolded();

          otSidebarDump().then((afterReopen) => {
            expect(afterReopen.orderBookExpanded, 'OB expanded').to.eq(true);
            expect(
              afterReopen.infoTop ?? 0,
              'reopen must not move Info top',
            ).to.be.closeTo(infoTopNoted, INFO_Y_TOL_PX);
            expect(
              afterReopen.infoBottom ?? 0,
              'reopen must not move Info bottom',
            ).to.be.closeTo(infoBottomNoted, INFO_Y_TOL_PX);
            expect(
              afterReopen.obHeight ?? 0,
              'reopen reached walls-only painted height',
            ).to.be.greaterThan(90);

            dragInfoHeader(INFO_AFTER_OPEN_DOWN_PX);
            assertOrderBookLayoutSettled();
            dragInfoHeader(INFO_AFTER_OPEN_UP_PX);
            assertOrderBookLayoutSettled();
            waitOrderBookExpandedWalls();
            assertOrderBookWallsOnlyFolded();

            otSidebarDump().then((afterInfoRoundTrip) => {
              expect(
                afterInfoRoundTrip.orderBookExpanded,
                'OB still expanded after Info down/up',
              ).to.eq(true);
              expect(
                afterInfoRoundTrip.obHeight ?? 0,
                'walls-only height after Info down/up',
              ).to.be.greaterThan(90);
            });
          });
        });
      });
    });
  });
});
