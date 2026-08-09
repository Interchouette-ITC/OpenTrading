// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Playwright sidebar helpers for scenarios (steps only — no asserts).
 * Twin of www-e2e/src/support/sidebar.ts visit / wait / drag / scroll.
 */
import type { Page } from '@playwright/test';
import { VIEWPORT_HORIZONTAL, VIEWPORT_VERTICAL } from './geometry';

export { VIEWPORT_HORIZONTAL, VIEWPORT_VERTICAL };

export const DISPLAY_SETTINGS_KEY = 'open-trading.ui.display-settings';
export const ORDER_BOOK_EXPANDED_KEY =
  'open-trading.detail.order-book-expanded';
export const DETAIL_EXPANDED_KEY = 'open-trading.detail.expanded';
export const LAYOUT_KEY = 'open-trading.widgetbar.layout-settings';
export const CHART_LOAD_DEBUG_STORAGE_KEY = 'open-trading.chart-load-debug';
export const OB_LAYOUT_DEBUG_STORAGE_KEY = 'open-trading.ob-layout-debug';
export const LEGAL_ACCEPTANCE_STORAGE_KEY = 'ot_legal_acceptance';
export const LEGAL_VERSION = '2026-07-09';

export const SEL = {
  detail: '[data-test-id-widget-type="detail"]',
  detailHeader: '[data-test-id="detail-section-header"]',
  orderbook: '[data-test-id-widget-type="orderbook"]',
  orderbookHeader: '[data-test-id="orderbook-section-header"]',
  orderbookBody: '.order-book-panel__body',
  orderbookScroll: '.order-book-panel__scroll',
  orderbookMid: '.order-book-panel__spread-mid',
  orderbookRow: '.order-book-panel__row',
  priceValue: '.detail__price-value',
  performance: '.detail__performance',
  detailScroll: '.detail__scroll',
  loadingBlock: '.detail__loading-block',
} as const;

export type VisitSidebarOptions = {
  clearLayout?: boolean;
  orderBookExpanded?: '0' | '1';
  detailExpanded?: '0' | '1';
  viewport?: { width: number; height: number };
};

/** Seeds display-settings light + storage and opens `/`. Dark only when a scenario opts in. */
export async function visitSidebar(
  page: Page,
  options: VisitSidebarOptions = {},
): Promise<void> {
  const {
    clearLayout = true,
    orderBookExpanded,
    detailExpanded,
    viewport = VIEWPORT_HORIZONTAL,
  } = options;

  await page.setViewportSize(viewport);
  await page.addInitScript(
    ({
      clearLayout,
      orderBookExpanded,
      detailExpanded,
      displaySettingsKey,
      layoutKey,
      obKey,
      detailKey,
      chartKey,
      obLayoutDebugKey,
      legalKey,
      legalVersion,
      displaySettingsJson,
    }) => {
      localStorage.setItem(displaySettingsKey, displaySettingsJson);
      localStorage.setItem(chartKey, '1');
      localStorage.setItem(obLayoutDebugKey, '1');
      localStorage.removeItem('chart-interval');
      if (clearLayout) {
        localStorage.removeItem(layoutKey);
        localStorage.removeItem(obKey);
        localStorage.removeItem(detailKey);
      }
      if (orderBookExpanded != null) {
        localStorage.setItem(obKey, orderBookExpanded);
      }
      if (detailExpanded != null) {
        localStorage.setItem(detailKey, detailExpanded);
      }
      localStorage.setItem(
        legalKey,
        JSON.stringify({
          version: legalVersion,
          acceptedAt: new Date().toISOString(),
          context: 'hosted',
        }),
      );
    },
    {
      clearLayout,
      orderBookExpanded,
      detailExpanded,
      displaySettingsKey: DISPLAY_SETTINGS_KEY,
      layoutKey: LAYOUT_KEY,
      obKey: ORDER_BOOK_EXPANDED_KEY,
      detailKey: DETAIL_EXPANDED_KEY,
      chartKey: CHART_LOAD_DEBUG_STORAGE_KEY,
      obLayoutDebugKey: OB_LAYOUT_DEBUG_STORAGE_KEY,
      legalKey: LEGAL_ACCEPTANCE_STORAGE_KEY,
      legalVersion: LEGAL_VERSION,
      displaySettingsJson: JSON.stringify({
        themeMode: 'light',
        lightStart: '08:00',
        darkStart: '20:00',
        clockMode: 'utc',
      }),
    },
  );
  await page.goto('/');
}

/** Waits until Information price + PERFORMANCE cards exist (no assert). */
export async function waitInfoPaintSettled(
  page: Page,
  timeout = 45_000,
): Promise<void> {
  await page.waitForSelector(SEL.priceValue, { timeout, state: 'visible' });
  await page.waitForFunction(
    () => !document.querySelector(".performance-panel[aria-busy='true']"),
    { timeout },
  );
  await page.waitForSelector(`${SEL.performance} .performance-panel__card`, {
    timeout,
  });
  await page.waitForTimeout(500);
}

/** Waits until sidebar probe exists. */
export async function waitOtSidebarProbe(
  page: Page,
  timeout = 20_000,
): Promise<void> {
  await page.waitForFunction(
    () =>
      typeof (window as Window & { __otSidebar?: { dump?: () => string } })
        .__otSidebar?.dump === 'function',
    { timeout },
  );
}

/** Shell settle: probe + info paint. */
export async function waitAppUiReady(page: Page): Promise<void> {
  await waitOtSidebarProbe(page);
  await waitInfoPaintSettled(page);
}

/** Scroll Information body to bottom. */
export async function scrollInfoBodyToBottom(page: Page): Promise<void> {
  await page.locator(SEL.detailScroll).evaluate((el) => {
    (el as HTMLElement).scrollTop = (el as HTMLElement).scrollHeight;
  });
}

/** Reset Information body scroll. */
export async function resetInfoBodyScroll(page: Page): Promise<void> {
  await page.locator(SEL.detailScroll).evaluate((el) => {
    (el as HTMLElement).scrollTop = 0;
  });
}

/**
 * Scrolls the order-book body slot (`overflow-y: auto`, hidden scrollbar).
 * Uses the element scroll position — not a layout rem hack.
 */
export async function scrollOrderBookBody(
  page: Page,
  to: 'bottom' | number,
): Promise<void> {
  await page.locator(SEL.orderbookScroll).evaluate((el, target) => {
    const node = el as HTMLElement;
    if (target === 'bottom') {
      node.scrollTop = node.scrollHeight;
    } else {
      node.scrollTop = target;
    }
  }, to);
  await page.waitForTimeout(200);
}

/** Drag Information header down by `dy` CSS pixels (positive = down). */
export async function dragInfoHeader(page: Page, dy: number): Promise<void> {
  const header = page.locator(SEL.detailHeader);
  const box = await header.boundingBox();
  if (!box) return;
  const x = box.x + box.width / 2;
  const y0 = box.y + box.height / 2;
  await page.mouse.move(x, y0);
  await page.mouse.down();
  const steps = 12;
  for (let i = 1; i <= steps; i += 1) {
    await page.mouse.move(x, y0 + (dy * i) / steps);
  }
  await page.mouse.up();
}

const TICKER_RESERVED = new Set([
  'exchanges',
  'search',
  'browse',
  'popular',
  'ohlc',
  'performance',
  'orderbook',
  'trades',
]);

/** Delays GET /api/markets/:symbol (ticker) like Cypress info-6. */
export async function installSlowTicker(
  page: Page,
  delayMs = 12_000,
): Promise<void> {
  await page.route(/\/api\/markets\/[^/?]+(\?.*)?$/, async (route) => {
    const url = route.request().url();
    const pathOnly = url.replace(/\?.*$/, '');
    const symbol = decodeURIComponent(pathOnly.split('/').pop() ?? '');
    if (TICKER_RESERVED.has(symbol) || route.request().method() !== 'GET') {
      await route.continue();
      return;
    }
    await new Promise((r) => setTimeout(r, delayMs));
    await route.continue();
  });
}

/** Waits until loading block is present. */
export async function waitInfoLoading(
  page: Page,
  timeout = 8_000,
): Promise<void> {
  await page.waitForSelector(`${SEL.detail} ${SEL.loadingBlock}`, {
    timeout,
    state: 'attached',
  });
}

/** Clicks the Information section header to toggle collapsed / expanded. */
export async function clickInfoHeader(page: Page): Promise<void> {
  await page.locator(SEL.detailHeader).click();
}

/** Clicks the Order book section header to toggle collapsed / expanded. */
export async function clickObHeader(page: Page): Promise<void> {
  await page.locator(SEL.orderbookHeader).click();
}

/** Waits until expanded OB has Mid + at least one depth row visible. */
export async function waitObBookReady(
  page: Page,
  timeout = 45_000,
): Promise<void> {
  await page.waitForSelector('.order-book-panel--expanded', {
    timeout,
    state: 'attached',
  });
  await page.waitForSelector(SEL.orderbookMid, { timeout, state: 'visible' });
  await page.waitForSelector(SEL.orderbookRow, { timeout, state: 'visible' });
  await page.waitForTimeout(300);
}

/** Drag Order book header by `dy` CSS pixels (positive = down). */
export async function dragObHeader(page: Page, dy: number): Promise<void> {
  const header = page.locator(SEL.orderbookHeader);
  const box = await header.boundingBox();
  if (!box) return;
  const x = box.x + box.width / 2;
  const y0 = box.y + box.height / 2;
  await page.mouse.move(x, y0);
  await page.mouse.down();
  const steps = 12;
  for (let i = 1; i <= steps; i += 1) {
    await page.mouse.move(x, y0 + (dy * i) / steps);
  }
  await page.mouse.up();
}

/**
 * Drags the top OB resize handle upward in repeated short strokes to push the
 * orderbook toward its maximum height (Y-max scenario setup).
 */
export async function dragOrderBookTopHandleToMax(page: Page): Promise<void> {
  const handle = page
    .locator('.widgetbar-page--resizable .widgetbar-widgethandle')
    .first();
  const box = await handle.boundingBox();
  if (!box) {
    return;
  }
  const x = box.x + box.width / 2;
  const startY = box.y + box.height / 2;
  const strokeDy = -(8 * 16);
  for (let stroke = 0; stroke < 14; stroke += 1) {
    await page.mouse.move(x, startY);
    await page.mouse.down();
    const steps = 12;
    for (let i = 1; i <= steps; i += 1) {
      await page.mouse.move(x, startY + (strokeDy * i) / steps);
    }
    await page.mouse.up();
  }
  await page.locator(SEL.detailHeader).hover();
}
