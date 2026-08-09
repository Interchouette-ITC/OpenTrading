// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * info-1013 — horizontal collapsed drag-up must be monotonic (no paint ↔ signal
 * ping-pong).
 */

import {
  SEL,
  VIEWPORT_HORIZONTAL,
  assertInfoCollapsedInPlace,
  assertInfoExpandedAtTop,
  assertOrderBookSlotStable,
  assertWatchlistFiveAssetsVisible,
  assertYSamplesStable,
  clickInfoHeader,
  countGapRemDropsOnDragUp,
  countInfoTopReversalsOnDragUp,
  dragInfoHeader,
  dragInfoHeaderExpectObStable,
  dragInfoHeaderSampled,
  orderBookSlotBaseline,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '1013-info-1-horizontal-drag-up-monotonic';
const DRAG_DOWN_PX = 8 * 16;
const DRAG_UP_PX = -(26 * 16);
const SAMPLE_STEPS = 40;

describe('sidebar / information / info-1013 drag-up monotonic horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('Info', SHOT_ID);
  });

  it('info-1013-horizontal-drag-up-monotonic: no chrome/gap oscillation on drag-up', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();
    cy.get(SEL.detailHeader).should('be.visible');

    otSidebarDump().then((load) => {
      const yMaxTop = load.infoTop ?? 0;
      const obBaseline = orderBookSlotBaseline(load);
      clickInfoHeader();
      assertInfoCollapsedInPlace(yMaxTop);
      assertOrderBookSlotStable(obBaseline);
      dragInfoHeaderExpectObStable(DRAG_DOWN_PX, obBaseline);
      otSidebarDump().then((dragged) => {
        clickInfoHeader();
        assertInfoExpandedAtTop(dragged.infoTop ?? 0);
        assertOrderBookSlotStable(obBaseline);
        clickInfoHeader();
        assertInfoCollapsedInPlace(dragged.infoTop ?? 0);
        assertOrderBookSlotStable(obBaseline);

        otSidebarDump().then((pre) => {
          const gap = pre.infoLayout?.infoLeftoverRem ?? 0;
          const contentFit = pre.infoLayout?.contentFitRem ?? 0;
          const gapMax = Math.max(0, contentFit - 2.5);
          const roomUpRem = gapMax - gap;
          expect(
            roomUpRem,
            'partial headroom (not at gapMax)',
          ).to.be.greaterThan(2);
          expect(roomUpRem, 'meaningful climb left').to.be.lessThan(
            gapMax - 0.5,
          );

          dragInfoHeaderSampled(DRAG_UP_PX, SAMPLE_STEPS).then(
            ({ infoTops, gapRems, obTops }) => {
              const topReversals = countInfoTopReversalsOnDragUp(infoTops);
              const gapDrops = countGapRemDropsOnDragUp(gapRems);
              expect(topReversals, 'infoTop never jumps down').to.eq(0);
              expect(gapDrops, 'info-leftover never drops mid-gesture').to.eq(
                0,
              );
              assertYSamplesStable(
                obTops,
                Math.round(obBaseline.obTop ?? 0),
                4,
                'OB top during Info drag-up',
              );
              expect(
                infoTops[infoTops.length - 1],
                'ends at or above start Y',
              ).to.be.lessThan(infoTops[0] + 2);
              assertOrderBookSlotStable(obBaseline);
              assertWatchlistFiveAssetsVisible();
            },
          );
        });
      });
    });
    cy.screenshotUi('Info', SHOT_ID);
  });
});
