// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  SEL,
  VIEWPORT_VERTICAL,
  assertOrderBookLayoutSettled,
  clickObHeader,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const DEPTH = 20;
const SHOT_ID = '2068-ob-1-open-deep-book-no-leftover-cover-vertical';

describe('sidebar / order-book / ob-2068 open deep book vertical', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('opening a deep book uses available space before leaving a gap below clipped rows', () => {
    const book = {
      bids: Array.from({ length: DEPTH }, (_, i) => ({
        price: 64010 - i * 10,
        quantity: 1 + i / 10,
      })),
      asks: Array.from({ length: DEPTH }, (_, i) => ({
        price: 64022 + i * 10,
        quantity: 1 + i / 10,
      })),
    };
    cy.intercept('GET', '**/api/markets/*/orderbook*', {
      statusCode: 200,
      body: {
        bids: book.bids.map(({ price, quantity }) => [
          String(price),
          String(quantity),
        ]),
        asks: book.asks.map(({ price, quantity }) => [
          String(price),
          String(quantity),
        ]),
      },
    });
    visitSidebar({
      viewport: VIEWPORT_VERTICAL,
      clearLayout: true,
      orderBook: book,
    });
    waitAppUiReady();
    waitInfoPaintSettled();
    clickObHeader();
    cy.get(SEL.orderbookRowAsk).should('have.length', DEPTH);
    cy.get(SEL.orderbookRowBid).should('have.length', DEPTH);
    assertOrderBookLayoutSettled();

    cy.document().should((doc) => {
      const required = (selector: string): HTMLElement => {
        const element = doc.querySelector<HTMLElement>(selector);
        expect(element, selector).to.exist;
        return element!;
      };
      const scroll = required('.order-book-panel__scroll');
      const content = required('.order-book-panel__content-inner');
      const leftover = required(SEL.obLeftover).getBoundingClientRect();
      const scrollBox = scroll.getBoundingClientRect();
      const contentBox = content.getBoundingClientRect();
      const hiddenDepth = Math.max(0, contentBox.bottom - scrollBox.bottom);
      const avoidableClip = Math.min(hiddenDepth, leftover.height);

      expect(
        avoidableClip,
        `opening only: leftover=${leftover.height.toFixed(1)}px, ` +
          `hidden depth=${hiddenDepth.toFixed(1)}px; leftover must not ` +
          'take available space from the order-book bottom',
      ).to.be.at.most(1);
      for (const selector of [SEL.orderbookMid, SEL.orderbookRowBid]) {
        const row = required(selector).getBoundingClientRect();
        expect(row.top, `${selector} inside book top`).to.be.at.least(
          scrollBox.top - 1,
        );
        expect(row.bottom, `${selector} inside book bottom`).to.be.at.most(
          scrollBox.bottom + 1,
        );
      }
    });
    cy.get(SEL.orderbookMid).should('be.visible').and('contain.text', 'Mid');
    cy.get(SEL.orderbookRowBid).first().should('be.visible');
  });
});
