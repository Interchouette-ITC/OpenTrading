// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * info-1010 — collapsed drag-up cannot pass content-fit max Y (vertical).
 */

import {
  LAYOUT_KEY,
  SEL,
  VIEWPORT_VERTICAL,
  assertInfoCollapsedInPlace,
  assertInfoExpandedAtTop,
  assertInfoPackedUnderOrderBook,
  assertOrderBookHeaderVisible,
  assertOrderBookSlotStable,
  assertWatchlistFiveAssetsVisible,
  clickInfoHeader,
  dragInfoHeaderExpectObStable,
  orderBookSlotBaseline,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '1010-info-2-collapse-drag-up-clamp-vertical';
const DRAG_UP_PX = -(5 * 16);

describe('sidebar / information / info-1010 collapse-drag-up-clamp vertical', () => {
  afterEach(() => {
    cy.screenshotUi('Info', SHOT_ID);
  });

  it('info-1010-collapse-drag-up-clamp-vertical: cannot lift above content-fit Y', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_VERTICAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    assertWatchlistFiveAssetsVisible();
    cy.get(SEL.detailHeader).should('be.visible');
    cy.get(SEL.stats).should('be.visible');
    cy.get(SEL.performance).should('be.visible');
    otSidebarDump().then((before) => {
      const startTop = before.infoTop ?? 0;
      const obBaseline = orderBookSlotBaseline(before);
      clickInfoHeader();
      assertInfoCollapsedInPlace(startTop);
      assertOrderBookSlotStable(obBaseline);
      assertWatchlistFiveAssetsVisible();
      dragInfoHeaderExpectObStable(DRAG_UP_PX, obBaseline);
      otSidebarDump().then((afterDrag) => {
        expect(
          afterDrag.infoTop ?? 0,
          'no lift above content-fit Y',
        ).to.be.closeTo(startTop, 4);
        cy.window().should((win) => {
          const raw = win.localStorage.getItem(LAYOUT_KEY);
          expect(raw, 'layout storage').to.be.a('string');
          const data = JSON.parse(raw!);
          const detail = data?.widgets?.detail?.find((e: { id?: string }) =>
            e.id?.startsWith('detail.'),
          );
          const heightRem = detail?.heightRem ?? 0;
          const infoLeftoverRem = detail?.infoLeftoverRem ?? 0;
          expect(infoLeftoverRem, 'stored gap ≤ content max').to.be.at.most(
            Math.max(0, heightRem - 2.5) + 0.05,
          );
        });
        clickInfoHeader();
        assertInfoExpandedAtTop(startTop);
        cy.get(SEL.performance).should('be.visible');
        assertOrderBookHeaderVisible();
        assertInfoPackedUnderOrderBook();
        assertOrderBookSlotStable(obBaseline);
        assertWatchlistFiveAssetsVisible();
      });
    });
    cy.screenshotUi('Info', SHOT_ID);
  });
});
