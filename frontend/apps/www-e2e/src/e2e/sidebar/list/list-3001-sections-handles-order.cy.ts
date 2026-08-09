// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * list-3001 — page stack and section child order (current grid).
 * Page: list | orderbook-section | ob-leftover | detail-section.
 * Orderbook section: list-leftover → OB handle → orderbook.
 * Detail section: Info handle → detail → info-leftover.
 */

import {
  VIEWPORT_HORIZONTAL,
  visitSidebar,
  waitAppUiReady,
} from '../../../support/sidebar';

const SHOT_ID = '3001-list-1-sections-handles-order';

describe('sidebar / list / list-3001 sections handles order', () => {
  afterEach(() => {
    cy.screenshotUi('List', SHOT_ID);
  });

  it('list-3001-sections-handles-order: three sections and two handles', () => {
    visitSidebar({
      clearLayout: true,
      viewport: VIEWPORT_HORIZONTAL,
    });
    waitAppUiReady();

    cy.get('.widgetbar-page--resizable.active').within(() => {
      cy.get('[data-test-id-widget-type="watchlist"]').should('exist');
      cy.get('[data-test-id-widget-type="orderbook"]').should('exist');
      cy.get('[data-test-id-widget-type="detail"]').should('exist');
      cy.get('.widgetbar-widgethandle').should('have.length', 2);
      cy.get('[data-test-id="widgetbar-ob-handle"]').should('exist');
      cy.get('[data-test-id="widgetbar-info-handle"]').should('exist');
    });

    cy.window().should((win) => {
      const page = win.document.querySelector(
        '.widgetbar-page--resizable',
      ) as HTMLElement | null;
      expect(page, 'resizable page').to.not.eq(null);

      const pageKids = [...page!.children].map((el) => {
        if (el.classList.contains('widgetbar-ob-leftover'))
          return 'ob-leftover';
        if (el.getAttribute('data-test-id') === 'widgetbar-section-list') {
          return 'list';
        }
        if (el.getAttribute('data-test-id') === 'widgetbar-section-orderbook') {
          return 'orderbook-section';
        }
        if (el.getAttribute('data-test-id') === 'widgetbar-section-detail') {
          return 'detail-section';
        }
        return el.getAttribute('data-test-id') ?? el.className;
      });
      expect(pageKids).to.deep.eq([
        'list',
        'orderbook-section',
        'ob-leftover',
        'detail-section',
      ]);

      const obSection = page!.querySelector(
        '[data-test-id="widgetbar-section-orderbook"]',
      ) as HTMLElement;
      const obKids = [...obSection.children].map((el) => {
        if (el.classList.contains('widgetbar-list-leftover')) {
          return 'list-leftover';
        }
        if (el.getAttribute('data-test-id') === 'widgetbar-ob-handle') {
          return 'ob-handle';
        }
        return el.getAttribute('data-test-id-widget-type') ?? el.className;
      });
      expect(obKids).to.deep.eq(['list-leftover', 'ob-handle', 'orderbook']);

      const detailSection = page!.querySelector(
        '[data-test-id="widgetbar-section-detail"]',
      ) as HTMLElement;
      const detailKids = [...detailSection.children].map((el) => {
        if (el.getAttribute('data-test-id') === 'widgetbar-info-handle') {
          return 'info-handle';
        }
        if (el.classList.contains('widgetbar-info-leftover')) {
          return 'info-leftover';
        }
        return el.getAttribute('data-test-id-widget-type') ?? el.className;
      });
      expect(detailKids).to.deep.eq(['info-handle', 'detail', 'info-leftover']);
    });
  });
});
