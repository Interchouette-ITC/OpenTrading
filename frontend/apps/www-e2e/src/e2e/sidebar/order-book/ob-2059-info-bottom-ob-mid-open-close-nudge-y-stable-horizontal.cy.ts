// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2059 — load → Info toward bottom → park collapsed OB in mid → note Y →
 * open/close → OB Y unchanged → nudge OB ~1–2rem (still mid, not walls floor) →
 * open → OB Y unchanged. Grow-down must not climb via list-leftover.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertOrderBookLayoutSettled,
  assertWatchlistFiveAssetsVisible,
  clickObHeader,
  dragInfoHeader,
  dragObHeader,
  ensureOrderBookCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookExpandedWalls,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID =
  '2059-ob-1-info-bottom-ob-mid-open-close-nudge-y-stable-horizontal';
/** Park Information toward page bottom (short slot, large mid under book). */
const INFO_TOWARD_BOTTOM_PX = 28 * 16;
/** Park collapsed OB into mid under Information. */
const OB_MID_DOWN_PX = 12 * 16;
/** Small nudge while still mid — not flush / not walls-only climb. */
const OB_NUDGE_PX = 2 * 16;
const OB_Y_TOL_PX = 2;

describe('sidebar / order-book / ob-2059 info bottom ob mid open close nudge y stable horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2059-info-bottom-ob-mid-open-close-nudge-y-stable-horizontal: mid open/close and nudge keep OB Y', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();

    dragInfoHeader(INFO_TOWARD_BOTTOM_PX);
    assertOrderBookLayoutSettled();

    dragObHeader(OB_MID_DOWN_PX);
    assertOrderBookLayoutSettled();

    otSidebarDump().then((parked) => {
      const y0 = parked.obTop ?? 0;
      const mid0 = (parked.infoTop ?? 0) - (parked.obBottom ?? 0);
      expect(y0, 'OB Y after mid park').to.be.greaterThan(0);
      expect(mid0, 'mid under Info before open').to.be.greaterThan(80);
      expect(
        parked.obLayout?.obLeftoverRem ?? parked.obLeftoverRem ?? 0,
        'signal mid before open',
      ).to.be.greaterThan(4);
      expect(parked.orderBookExpanded, 'OB collapsed before open').to.eq(false);

      clickObHeader();
      waitOrderBookExpandedWalls();
      assertOrderBookLayoutSettled();

      otSidebarDump().then((afterOpen) => {
        expect(afterOpen.orderBookExpanded, 'OB expanded').to.eq(true);
        expect(
          afterOpen.obTop ?? 0,
          'open must not move OB Y (grow-down into mid)',
        ).to.be.closeTo(y0, OB_Y_TOL_PX);
      });

      ensureOrderBookCollapsed();
      assertOrderBookLayoutSettled();

      otSidebarDump().then((afterClose) => {
        expect(afterClose.orderBookExpanded, 'OB collapsed again').to.eq(false);
        expect(
          afterClose.obTop ?? 0,
          'close must not move OB Y (park body as mid)',
        ).to.be.closeTo(y0, OB_Y_TOL_PX);

        const y1 = afterClose.obTop ?? 0;
        dragObHeader(OB_NUDGE_PX);
        assertOrderBookLayoutSettled();

        otSidebarDump().then((afterNudge) => {
          const y2 = afterNudge.obTop ?? 0;
          const mid2 = (afterNudge.infoTop ?? 0) - (afterNudge.obBottom ?? 0);
          expect(y2, 'nudge moved OB down').to.be.greaterThan(y1 + 8);
          expect(mid2, 'still mid after nudge (not flush)').to.be.greaterThan(
            48,
          );
          expect(
            afterNudge.obLayout?.obLeftoverRem ?? afterNudge.obLeftoverRem ?? 0,
            'signal mid after nudge',
          ).to.be.greaterThan(2);
          expect(
            afterNudge.obLayout?.listLeftoverRem ??
              afterNudge.listLeftoverRem ??
              0,
            'list leftover above OB after nudge',
          ).to.be.greaterThan(2);

          clickObHeader();
          waitOrderBookReady();
          assertOrderBookLayoutSettled();

          otSidebarDump().then((afterNudgeOpen) => {
            expect(afterNudgeOpen.orderBookExpanded, 'OB expanded').to.eq(true);
            expect(
              afterNudgeOpen.obTop ?? 0,
              'nudge-open must not climb OB Y via list-leftover',
            ).to.be.closeTo(y2, OB_Y_TOL_PX);
            expect(
              afterNudgeOpen.obLayout?.listLeftoverRem ??
                afterNudgeOpen.listLeftoverRem ??
                0,
              'list leftover must not shrink on mid grow-down open',
            ).to.be.closeTo(
              afterNudge.obLayout?.listLeftoverRem ??
                afterNudge.listLeftoverRem ??
                0,
              0.25,
            );
          });
        });
      });
    });
  });
});
