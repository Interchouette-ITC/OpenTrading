// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2065 — collapsed OB climb offset (listCompress / leftover) survives reload.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertOrderBookLayoutSettled,
  dragObHeaderOneGesture,
  dumpObLeftoverRem,
  ensureInfoCollapsed,
  otSidebarDump,
  readWidgetbarOrderbookStorage,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const SHOT_ID = '2065-ob-1-layout-offset-reload-horizontal';
const OB_DRAG_UP_PX = -(16 * 16);

describe('sidebar / order-book / ob-2065 layout offset reload horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2065-layout-offset-reload-horizontal: climb rem restored after reload', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    ensureInfoCollapsed();
    assertOrderBookLayoutSettled();

    cy.get('.widgetbar-widget-orderbook--collapsed').should('exist');

    dragObHeaderOneGesture(OB_DRAG_UP_PX);
    assertOrderBookLayoutSettled();

    otSidebarDump().then((afterClimb) => {
      const leftover = dumpObLeftoverRem(afterClimb);
      const compress = afterClimb.listCompressRem ?? 0;
      const climbRem = leftover + compress;
      expect(climbRem, 'climb rem after drag-up').to.be.greaterThan(1);
      expect(afterClimb.orderBookExpanded, 'OB still collapsed').to.eq(false);

      readWidgetbarOrderbookStorage().then((stored) => {
        expect(stored, 'layout saved').to.not.eq(null);
        const storedClimb =
          (stored?.obLeftoverRem ?? 0) + (stored?.listCompressRem ?? 0);
        expect(storedClimb, 'stored climb rem').to.be.greaterThan(0.5);

        cy.stubMarketsForSpec();
        cy.reload();
        cy.closeDisclaimer();
        waitAppUiReady();
        cy.get('.widgetbar-widget-orderbook--collapsed').should('exist');

        readWidgetbarOrderbookStorage().should((after) => {
          expect(after, 'layout after reload').to.not.eq(null);
          const afterClimbStored =
            (after?.obLeftoverRem ?? 0) + (after?.listCompressRem ?? 0);
          expect(
            afterClimbStored,
            'stored climb rem after reload',
          ).to.be.closeTo(storedClimb, 2);
        });

        otSidebarDump().should((d) => {
          const painted = dumpObLeftoverRem(d) + (d.listCompressRem ?? 0);
          expect(painted, 'painted climb rem after reload').to.be.greaterThan(
            0.5,
          );
        });
      });
    });
  });
});
