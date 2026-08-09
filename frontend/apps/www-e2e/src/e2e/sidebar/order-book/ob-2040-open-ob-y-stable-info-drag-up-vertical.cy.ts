// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Vertical counterpart of ob-2040, including expanded Information dragged
 * past content-fit maximum until the pointer crosses the order book.
 */

import {
  SEL,
  VIEWPORT_VERTICAL,
  assertInfoChromeAtContentFitYMax,
  assertOrderBookLayoutSettled,
  assertOrderBookPaintNotClipped,
  assertOrderBookSlotStable,
  clickObHeader,
  dragInfoHeader,
  orderBookSlotBaseline,
  otSidebarDump,
  type OtSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookReady,
} from '../../../support/sidebar';

const SHOT_ID = '2040-ob-1-open-ob-y-stable-info-drag-up-vertical';

function assertMidBarVisible(): void {
  cy.get(SEL.orderbookMid).should('be.visible').and('contain.text', 'Mid');
  cy.get('.order-book-panel__spread').should('be.visible');
}

interface LeftoverFrame {
  leftoverHeight: number;
  scrollHeight: number;
}

/**
 * Bug probe: `widgetbar-ob-leftover` must stay below the painted OB body.
 * Failure messages carry phase/frame + rects so the drag state is in the log.
 */
function assertLeftoverNotOverBook(
  phase: string,
  atMax?: LeftoverFrame,
): Cypress.Chainable<LeftoverFrame> {
  return cy
    .document({ log: false })
    .should((doc) => {
      const rect = (selector: string): DOMRect => {
        const el = doc.querySelector<HTMLElement>(selector);
        expect(el, selector).to.not.eq(null);
        return el!.getBoundingClientRect();
      };
      const leftover = rect(SEL.obLeftover);
      const scroll = rect('.order-book-panel__scroll');
      const mid = rect(SEL.orderbookMid);
      const info = rect(SEL.detail);
      const bid = rect(SEL.orderbookRowBid);
      const page = rect('.widgetbar-page--resizable');
      const win = doc.defaultView as unknown as Window & {
        __otSidebar: { dump: () => string };
      };
      const contentFitRem =
        (JSON.parse(win.__otSidebar.dump()) as OtSidebarDump).infoLayout
          ?.contentFitRem ?? 0;
      const infoMaxTop = page.bottom - contentFitRem * 16;
      const state =
        `[${phase}] infoTop=${info.top.toFixed(1)} (max-height top=${infoMaxTop.toFixed(1)}) infoH=${info.height.toFixed(1)} ` +
        `leftover=${leftover.top.toFixed(1)}..${leftover.bottom.toFixed(1)} ` +
        `(h=${leftover.height.toFixed(1)}) obScroll=${scroll.top.toFixed(1)}..` +
        `${scroll.bottom.toFixed(1)} mid=${mid.top.toFixed(1)}..${mid.bottom.toFixed(1)} bid=${bid.top.toFixed(1)}..${bid.bottom.toFixed(1)}`;
      expect(mid.bottom, `${state}: Mid bar above scroll clip`).to.be.at.most(
        scroll.bottom + 1,
      );
      expect(
        leftover.top,
        `${state}: leftover not over Mid bar`,
      ).to.be.at.least(mid.bottom - 1);
      if (leftover.height > 8) {
        expect(
          bid.bottom,
          `${state}: leftover void below OB while bids cut off`,
        ).to.be.at.most(scroll.bottom + 1);
      }
      if (atMax) {
        expect(
          leftover.height,
          `${state}: Info at max height, leftover must not grow`,
        ).to.be.at.most(atMax.leftoverHeight + 1);
        expect(
          scroll.height,
          `${state}: Info at max height, OB body must not shrink`,
        ).to.be.at.least(atMax.scrollHeight - 1);
      }
    })
    .then((doc) => ({
      leftoverHeight: doc
        .querySelector<HTMLElement>(SEL.obLeftover)!
        .getBoundingClientRect().height,
      scrollHeight: doc
        .querySelector<HTMLElement>('.order-book-panel__scroll')!
        .getBoundingClientRect().height,
    }));
}

function dragInfoHeaderFrameByFrame(
  dy: number,
  phase: string,
  atMax?: LeftoverFrame,
): void {
  cy.get(SEL.detailHeader).then(($header) => {
    const header = $header[0];
    const box = header.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const options = (clientY: number, buttons = 1): MouseEventInit => ({
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY,
      button: 0,
      buttons,
    });

    cy.window().then((win) => {
      header.dispatchEvent(new win.MouseEvent('mousedown', options(y)));
    });
    for (let step = 1; step <= 48; step += 1) {
      cy.window({ log: false }).then((win) => {
        win.dispatchEvent(
          new win.MouseEvent('mousemove', options(y + (dy * step) / 48)),
        );
        return new Cypress.Promise<void>((resolve) => {
          win.requestAnimationFrame(() =>
            win.requestAnimationFrame(() => resolve()),
          );
        });
      });
      assertLeftoverNotOverBook(
        `${phase} frame ${step}/48 pointerY=${(y + (dy * step) / 48).toFixed(0)}`,
        atMax,
      );
      assertMidBarVisible();
      assertOrderBookPaintNotClipped();
    }
    cy.window().then((win) => {
      win.dispatchEvent(new win.MouseEvent('mouseup', options(y + dy, 0)));
    });
  });
}

describe('sidebar / order-book / ob-2040 open ob y stable info drag up vertical', () => {
  afterEach(() => {
    cy.screenshotUi('OB', SHOT_ID);
  });

  it('ob-2040-vertical: expanded Info at maximum cannot pull leftover over the book', () => {
    visitSidebar({ clearLayout: true, viewport: VIEWPORT_VERTICAL });
    waitAppUiReady();
    waitInfoPaintSettled();
    cy.get(SEL.detail).should(
      'have.class',
      'widgetbar-widget-detail--expanded',
    );

    dragInfoHeader(8 * 16);
    assertOrderBookLayoutSettled();

    otSidebarDump().then((beforeOpen) => {
      clickObHeader();
      waitOrderBookReady();
      assertOrderBookLayoutSettled();
      assertMidBarVisible();
      assertLeftoverNotOverBook('after open');
      assertOrderBookPaintNotClipped();

      otSidebarDump().then((afterOpen) => {
        expect(afterOpen.obTop, 'open keeps OB header Y').to.be.closeTo(
          beforeOpen.obTop!,
          1,
        );
        expect(afterOpen.infoTop, 'open keeps Information Y').to.be.closeTo(
          beforeOpen.infoTop!,
          1,
        );
      });
    });

    // Reach content-fit maximum first, then test a separate futile gesture.
    dragInfoHeaderFrameByFrame(-VIEWPORT_VERTICAL.height, 'drag to max');
    assertOrderBookLayoutSettled();
    assertInfoChromeAtContentFitYMax();
    assertMidBarVisible();
    assertOrderBookPaintNotClipped();

    assertLeftoverNotOverBook('settled at max').then((leftoverAtMax) => {
      otSidebarDump().then((atMax) => {
        const baseline = orderBookSlotBaseline(atMax);
        const infoTop = atMax.infoTop!;
        const distance = infoTop - atMax.obTop! + 64;
        expect(distance, 'pointer travels past OB header').to.be.greaterThan(
          64,
        );

        dragInfoHeaderFrameByFrame(-distance, 'past max', leftoverAtMax);
        assertOrderBookLayoutSettled();
        assertInfoChromeAtContentFitYMax();
        assertOrderBookSlotStable(baseline, 1);
        assertMidBarVisible();
        assertOrderBookPaintNotClipped();
        cy.get(SEL.detail).should(
          'have.class',
          'widgetbar-widget-detail--expanded',
        );
        assertLeftoverNotOverBook('settled past max', leftoverAtMax);
      });
    });
  });
});
