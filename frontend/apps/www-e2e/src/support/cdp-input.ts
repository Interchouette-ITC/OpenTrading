// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * CDP pointer helpers for Cypress Electron.
 *
 * Raw mouseWheel alone did not move LWC. cy.realMouseWheel (after realHover on
 * canvas) works for zoom. cy.realMouseMove omits CDP `buttons` while pressed,
 * so LWC ignores drag. Use dispatchCdpPanDragOnPriceChart (mouseMoved with
 * buttons: 1) for required pan. Keep realMouseWheel for zoom.
 */

function priceChartCanvasOrHost(
  $host: JQuery<HTMLElement>,
): JQuery<HTMLElement> {
  const canvas = $host.find('canvas');
  return canvas.length
    ? canvas.first()
    : $host.find('[role="img"][aria-label^="Price chart"]').first();
}

function cdpMouse(params: Record<string, unknown>): Cypress.Chainable<unknown> {
  // Hard timeout — Cypress.automation can hang forever if another Cypress
  // owns the CDP session (never run two cypress against www-e2e at once).
  return cy.wrap(
    Cypress.automation('remote:debugger:protocol', {
      command: 'Input.dispatchMouseEvent',
      params,
    }),
    { log: false, timeout: 5_000 },
  );
}

/**
 * Native CDP drag on Price chart with left button held across moves.
 * Coordinates are viewport CSS pixels (CDP Input.dispatchMouseEvent).
 */
export function dispatchCdpPanDragOnPriceChart(dragPx = -80, steps = 8): void {
  cy.get('app-price-chart')
    .first()
    .then(($host) => {
      const $el = priceChartCanvasOrHost($host);
      const rect = $el[0]!.getBoundingClientRect();
      const startX = Math.round(rect.left + rect.width * 0.6);
      const startY = Math.round(rect.top + rect.height * 0.5);
      const endX = Math.round(startX + dragPx);
      cy.wrap($el).should('be.visible');
      return cdpMouse({
        type: 'mouseMoved',
        x: startX,
        y: startY,
        button: 'none',
        buttons: 0,
        pointerType: 'mouse',
      })
        .then(() =>
          cdpMouse({
            type: 'mousePressed',
            x: startX,
            y: startY,
            button: 'left',
            buttons: 1,
            clickCount: 1,
            pointerType: 'mouse',
          }),
        )
        .then(() => {
          const xs = Array.from({ length: steps }, (_, i) => {
            const t = (i + 1) / steps;
            return Math.round(startX + (endX - startX) * t);
          });
          return cy.wrap(xs, { log: false }).each((x: number) =>
            cdpMouse({
              type: 'mouseMoved',
              x,
              y: startY,
              button: 'left',
              buttons: 1,
              pointerType: 'mouse',
            }),
          );
        })
        .then(() =>
          cdpMouse({
            type: 'mouseReleased',
            x: endX,
            y: startY,
            button: 'left',
            buttons: 0,
            clickCount: 1,
            pointerType: 'mouse',
          }),
        );
    });
}

/** Dispatches several CDP mouseWheel ticks at the Price chart center. */
export function dispatchCdpMouseWheelOnPriceChart(
  ticks = 5,
  deltaY = -300,
): void {
  cy.get('app-price-chart')
    .first()
    .then(($host) => {
      const $el = priceChartCanvasOrHost($host);
      const rect = $el[0]!.getBoundingClientRect();
      const x = Math.round(rect.left + rect.width * 0.5);
      const y = Math.round(rect.top + rect.height * 0.5);
      cy.wrap($el).should('be.visible').click({ force: true });
      let chain: PromiseLike<unknown> = Cypress.Promise.resolve();
      for (let i = 0; i < ticks; i++) {
        chain = chain.then(() =>
          Cypress.automation('remote:debugger:protocol', {
            command: 'Input.dispatchMouseEvent',
            params: {
              type: 'mouseWheel',
              x,
              y,
              deltaX: 0,
              deltaY,
              pointerType: 'mouse',
            },
          }),
        );
      }
      return chain;
    });
}
