// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  SEL,
  VIEWPORT_HORIZONTAL,
  VIEWPORT_VERTICAL,
  assertOrderBookLayoutSettled,
  assertOrderBookPaintNotClipped,
  clickObHeader,
  ensureInfoCollapsed,
  otSidebarDump,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
  waitOrderBookExpandedWalls,
} from '../../../support/sidebar';

function dragCollapsedInfoToTop(distance: number): Cypress.Chainable<number[]> {
  return cy.get(SEL.detailHeader).then(($header) => {
    const header = $header[0];
    const box = header.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const tops: number[] = [];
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
    for (let step = 1; step <= 32; step += 1) {
      cy.window({ log: false }).then((win) => {
        win.dispatchEvent(
          new win.MouseEvent('mousemove', options(y - (distance * step) / 32)),
        );
        return new Cypress.Promise<void>((resolve) => {
          win.requestAnimationFrame(() => {
            win.requestAnimationFrame(() => {
              tops.push(header.getBoundingClientRect().top);
              resolve();
            });
          });
        });
      });
    }
    cy.window().then((win) => {
      win.dispatchEvent(
        new win.MouseEvent('mouseup', options(y - distance, 0)),
      );
    });
    return cy.then(() => tops);
  });
}

for (const [orientation, viewport] of [
  ['vertical', VIEWPORT_VERTICAL],
  ['horizontal', VIEWPORT_HORIZONTAL],
] as const) {
  describe(`sidebar / order-book / ob-2069 collapsed Info max drag ${orientation}`, () => {
    beforeEach(() => {
      visitSidebar({ clearLayout: true, viewport });
      waitAppUiReady();
      waitInfoPaintSettled();
      clickObHeader();
      waitOrderBookExpandedWalls();
      assertOrderBookLayoutSettled();
      ensureInfoCollapsed();
      assertOrderBookLayoutSettled();
    });

    afterEach(() => {
      const phase = Cypress.currentTest.title.includes('reopening')
        ? 'reopen'
        : 'clamp';
      cy.screenshotUi('OB', `2069-ob-${phase}-${orientation}`);
    });

    it('collapsed Information cannot pass its content-fit maximum over the open book', () => {
      otSidebarDump().then((before) => {
        const contentFit = before.infoLayout?.contentFitRem ?? 0;
        expect(contentFit, 'Information content-fit maximum').to.be.greaterThan(
          2.5,
        );
        cy.get('.widgetbar-page--resizable').then(($page) => {
          const maxTop =
            $page[0].getBoundingClientRect().bottom - contentFit * 16;
          dragCollapsedInfoToTop(viewport.height).then((tops) => {
            expect(
              Math.min(...tops),
              'collapsed Information never climbs above its content-fit Y max',
            ).to.be.at.least(maxTop - 8);
          });
        });
        assertOrderBookLayoutSettled();
      });
    });

    it('reopening Information after a full collapsed upward drag does not jump or displace book depth', () => {
      dragCollapsedInfoToTop(viewport.height);
      assertOrderBookLayoutSettled();
      otSidebarDump().then((beforeReopen) => {
        expect(beforeReopen.detailExpanded, 'Information collapsed').to.eq(
          false,
        );
        // Complete the reproduction even when the separate clamp test fails.
        cy.get(SEL.detailHeader).should('be.visible').click();
        waitInfoPaintSettled();
        assertOrderBookLayoutSettled();
        cy.get(SEL.detail).should(
          'have.class',
          'widgetbar-widget-detail--expanded',
        );
        cy.document().should((doc) => {
          const rect = (selector: string): DOMRect => {
            const element = doc.querySelector<HTMLElement>(selector);
            expect(element, selector).to.exist;
            return element!.getBoundingClientRect();
          };
          const info = rect(SEL.detail);
          const scroll = rect('.order-book-panel__scroll');
          const content = rect('.order-book-panel__content-inner');
          const leftover = rect(SEL.obLeftover);
          const jump = info.top - beforeReopen.infoTop!;
          const hiddenDepth = Math.max(0, content.bottom - scroll.bottom);
          expect(
            {
              informationStayedPut: Math.abs(jump) <= 1,
              leftoverDoesNotReplaceDepth:
                Math.min(hiddenDepth, leftover.height) <= 1,
            },
            `reopen: Info ${beforeReopen.infoTop!.toFixed(1)} -> ` +
              `${info.top.toFixed(1)} (jump ${jump.toFixed(1)}px), ` +
              `leftover ${leftover.height.toFixed(1)}px, ` +
              `hidden book depth ${hiddenDepth.toFixed(1)}px`,
          ).to.deep.eq({
            informationStayedPut: true,
            leftoverDoesNotReplaceDepth: true,
          });
        });
        assertOrderBookPaintNotClipped();
        if (orientation === 'vertical') {
          cy.get(SEL.orderbookMid)
            .should('be.visible')
            .and('contain.text', 'Mid');
          cy.get(SEL.orderbookRowBid).first().should('be.visible');
        }
      });
    });
  });
}
