// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ob-2063 — hydrate expanded walls-ish height with parked obLeftoverRem must not
 * paint a mid void (`widgetbar-ob-leftover` tall) under the book.
 */

import {
  VIEWPORT_HORIZONTAL,
  assertOrderBookBothWallsVisible,
  assertOrderBookLayoutSettled,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookExpandedWalls,
} from '../../../support/sidebar';

const SHOT_ID = '2063-ob-1-hydrate-walls-leftover-void-forbidden-horizontal';

const BAD_LAYOUT = JSON.stringify({
  landscape: {
    settings: { width: 545, collapsed: false, activeTab: 'base' },
    widgets: {
      detail: [{ id: 'detail.default', heightRem: 37.375, infoLeftoverRem: 0 }],
      orderbook: [
        {
          id: 'orderbook.default',
          heightRem: 7.9375,
          listLeftoverRem: 0,
          listCompressRem: 0,
          obLeftoverRem: 2.5,
        },
      ],
      alertRecent: [{ id: 'alertRecent.default', heightRem: 10 }],
    },
  },
});

describe('sidebar / order-book / ob-2063 hydrate walls leftover void forbidden horizontal', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2063-hydrate-walls-leftover-void-forbidden-horizontal: hydrate clears mid void', () => {
    visitSidebar({
      clearLayout: false,
      layoutJson: BAD_LAYOUT,
      viewport: VIEWPORT_HORIZONTAL,
    });
    cy.window().then((win) => {
      win.localStorage.setItem(
        'open-trading.detail.order-book-expanded',
        JSON.stringify({ landscape: '1' }),
      );
      win.localStorage.setItem(
        'open-trading.detail.expanded',
        JSON.stringify({ landscape: '1' }),
      );
    });
    cy.reload();
    waitAppUiReady();
    waitInfoPaintSettled();
    waitOrderBookExpandedWalls();
    assertOrderBookLayoutSettled();

    otSidebarDump().should((d) => {
      expect(d.orderBookExpanded, 'OB expanded').to.eq(true);
      expect(d.obLeftoverRem ?? 0, 'no parked mid rem').to.be.lessThan(0.25);
      expect(
        (d.infoTop ?? 0) - (d.obBottom ?? 0),
        'no mid gap',
      ).to.be.lessThan(4);
    });
    cy.get('[data-test-id="widgetbar-ob-leftover"]').should(($el) => {
      expect(
        ($el[0] as HTMLElement).getBoundingClientRect().height,
        'leftover paints ~0',
      ).to.be.lessThan(4);
    });
    assertOrderBookBothWallsVisible();
  });
});
