// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * info-1024 — clicking the Information chevron to collapse / expand must not
 * move the header chrome (asset · market meta) by any sub-pixel amount.
 * Expanded Information paints its rem slot like the order book; a content
 * height (auto) shorter than the slot used to shift the chrome down.
 */

import {
  SEL,
  VIEWPORT_HORIZONTAL,
  VIEWPORT_VERTICAL,
  visitSidebar,
  waitAppUiReady,
  waitInfoPaintSettled,
} from '../../../support/sidebar';

const META = `${SEL.detailHeader} .detail__chrome-meta`;
const CHEVRON = `${SEL.detailHeader} .detail__chevron`;

function metaTop(): Cypress.Chainable<number> {
  return cy.get(META).then(($m) => $m[0].getBoundingClientRect().top);
}

/** Expanded Information paints its rem slot, not its (sub-px) content height. */
function assertExpandedPaintsSlot(phase: string): void {
  cy.document().should((doc) => {
    const page = doc.querySelector<HTMLElement>('.widgetbar-page--resizable');
    const detail = doc.querySelector<HTMLElement>(SEL.detail);
    expect(page, 'sidebar page').to.exist;
    expect(detail, 'Information widget').to.exist;
    const slotPx =
      parseFloat(page!.style.getPropertyValue('--detail-height-rem')) * 16;
    expect(
      detail!.getBoundingClientRect().height,
      `${phase}: Information painted height vs slot ${slotPx}px`,
    ).to.be.closeTo(slotPx, 0.05);
  });
}

for (const [orientation, viewport] of [
  ['vertical', VIEWPORT_VERTICAL],
  ['horizontal', VIEWPORT_HORIZONTAL],
] as const) {
  describe(`sidebar / information / info-1024 chevron toggle chrome Y ${orientation}`, () => {
    afterEach(() => {
      cy.screenshotUi(
        'Info',
        `1024-info-1-chevron-toggle-chrome-y-${orientation}`,
      );
    });

    it('collapse / expand via chevron keeps the header meta Y fixed', () => {
      visitSidebar({ clearLayout: true, viewport });
      waitAppUiReady();
      waitInfoPaintSettled();
      cy.get('.detail__body').should('exist');
      assertExpandedPaintsSlot('load');
      metaTop().then((startTop) => {
        for (let i = 0; i < 4; i += 1) {
          cy.get(CHEVRON).click({ force: true });
          cy.get(`${SEL.detailHeader} .detail__toggle`).should(
            'have.attr',
            'aria-expanded',
            i % 2 === 0 ? 'false' : 'true',
          );
          if (i % 2 === 1) {
            waitInfoPaintSettled();
            assertExpandedPaintsSlot(`reopen ${(i + 1) / 2}`);
          }
          cy.get(META).should(($m) => {
            expect(
              $m[0].getBoundingClientRect().top,
              `meta Y after toggle ${i + 1}`,
            ).to.be.closeTo(startTop, 0.05);
          });
        }
        cy.get('.detail__body').should('exist');
      });
    });
  });
}
