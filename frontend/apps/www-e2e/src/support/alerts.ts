// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Alerts tab e2e helpers — seed store, open tab, Recent click/drag.
 */

import {
  VIEWPORT_HORIZONTAL,
  visitSidebar,
  waitAppUiReady,
  type VisitSidebarOptions,
} from './sidebar';

export const ALERT_RECENT_EXPANDED_KEY = 'open-trading.alerts.recent-expanded';

export const SEL_ALERTS = {
  tab: '.widgetbar-tab-btn[data-name="alerts"]',
  panel: 'app-alert-panel .alert-panel',
  list: '.alert-panel__widget--list',
  empty: '.alert-panel__empty',
  item: '.alert-panel__item',
  handle: '[data-test-id="alerts-list-recent-handle"]',
  recentHeader: '[data-test-id="alerts-recent-section-header"]',
  recentWidget: '.alert-panel__widget--recent',
  recentExpanded: '.alert-panel__widget--recent-expanded',
  recentCollapsed: '.alert-panel__widget--recent-collapsed',
  history: '.alert-panel__history',
  audioLockedBanner: '.alert-panel__status--audio',
  newAlertBtn: '[data-test-id="alerts-new-alert-btn"]',
  form: '[data-test-id="alerts-form"]',
  formCancel: '[data-test-id="alerts-form-cancel"]',
} as const;

const SEED_ALERT_ID = 'e2e-alert-6000';
const SEED_FIRING_ID = 'e2e-firing-6000';

/** Minimal Nest alert store for Alerts chrome / Recent tests. */
export function seedAlertsStoreBody(options?: {
  withAlertCard?: boolean;
  historyCount?: number;
}): Record<string, unknown> {
  const withAlertCard = options?.withAlertCard ?? true;
  const historyCount = options?.historyCount ?? 1;
  const now = new Date().toISOString();
  const alert = {
    id: SEED_ALERT_ID,
    kind: 'candle_sound',
    name: 'E2E BTC candle',
    enabled: true,
    symbol: 'BTCUSDT',
    exchangeId: 1,
    interval: '1d',
    candleSource: 'candles',
    marketType: 'spot',
    cooldownMs: 0,
    createdAt: now,
    updatedAt: now,
    soundUpId: 'tone-01-lumen',
    soundDownId: 'tone-02-cobalt',
    playOnUp: true,
    playOnDown: true,
    playOnFlat: false,
    soundFlatId: 'tone-03-prism',
    volumeUp: 0.75,
    volumeDown: 0.75,
    volumeFlat: 0.75,
  };
  const history = Array.from({ length: historyCount }, (_, i) => ({
    id: `${SEED_FIRING_ID}-${i}`,
    alertId: SEED_ALERT_ID,
    firedAt: now,
    symbol: 'BTCUSDT',
    summary: `E2E firing ${i + 1}`,
    payload: {
      direction: 'up',
      interval: '1d',
      audioPlayed: true,
    },
  }));
  return {
    version: 1,
    preferences: {
      globalMute: false,
      globalVolume: 0.75,
      pauseWhenHidden: true,
    },
    groups: [],
    alerts: withAlertCard ? [alert] : [],
    history,
  };
}

/** Intercept GET `/api/alerts` before visit so the Alerts tab paints seed data. */
export function interceptAlertsStore(
  body: Record<string, unknown> = seedAlertsStoreBody(),
): void {
  cy.intercept('GET', '**/api/alerts', {
    statusCode: 200,
    body,
  }).as('alertsStore');
}

export type VisitAlertsOptions = VisitSidebarOptions & {
  /** When false, skip seeded history (empty Recent). Default true. */
  seedHistory?: boolean;
  /** Include a list card. Default true when seeding history. */
  withAlertCard?: boolean;
  /** Force Recent expanded (`1`) or collapsed (`0`). Default expanded. */
  recentExpanded?: boolean;
};

/** Visit app, open Alerts tab, wait for panel chrome. */
export function visitAlerts(options: VisitAlertsOptions = {}): void {
  const {
    seedHistory = true,
    withAlertCard = true,
    recentExpanded = true,
    ...sidebarOpts
  } = options;

  interceptAlertsStore(
    seedAlertsStoreBody({
      withAlertCard: seedHistory ? withAlertCard : false,
      historyCount: seedHistory ? 2 : 0,
    }),
  );

  visitSidebar({
    ...sidebarOpts,
    viewport: sidebarOpts.viewport ?? VIEWPORT_HORIZONTAL,
    beforeLoad(win) {
      win.localStorage.setItem(
        ALERT_RECENT_EXPANDED_KEY,
        recentExpanded ? '1' : '0',
      );
      sidebarOpts.beforeLoad?.(win);
    },
  });

  cy.wait('@alertsStore');
  waitAppUiReady();
  openAlertsTab();
  cy.get(SEL_ALERTS.panel).should('be.visible');
}

/** Clicks the Alerts widgetbar tab. */
export function openAlertsTab(): void {
  cy.get(SEL_ALERTS.tab).should('be.visible').click();
  cy.get(SEL_ALERTS.panel, { timeout: 15_000 }).should('be.visible');
}

/** Click Recent header (toggle, not drag). */
export function clickRecentHeader(): void {
  cy.get(SEL_ALERTS.recentHeader)
    .should('be.visible')
    .then(($el) => {
      const box = $el[0].getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      cy.window().then((win) => {
        const opts = (clientY: number, buttons = 1) =>
          ({
            bubbles: true,
            cancelable: true,
            clientX: x,
            clientY,
            button: 0,
            buttons,
            view: win,
          }) as MouseEventInit;
        $el[0].dispatchEvent(new win.MouseEvent('mousedown', opts(y)));
        win.dispatchEvent(new win.MouseEvent('mouseup', opts(y, 0)));
      });
    });
}

/** Drag Recent header by `dy` CSS pixels (positive = down / shrink recent). */
export function dragRecentHeader(dy: number, steps = 16): void {
  cy.get(SEL_ALERTS.recentHeader)
    .should('be.visible')
    .then(($el) => {
      const box = $el[0].getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y0 = box.top + box.height / 2;
      cy.window().then((win) => {
        const opts = (clientY: number, buttons = 1) =>
          ({
            bubbles: true,
            cancelable: true,
            clientX: x,
            clientY,
            button: 0,
            buttons,
            view: win,
          }) as MouseEventInit;
        $el[0].dispatchEvent(new win.MouseEvent('mousedown', opts(y0)));
        win.dispatchEvent(
          new win.MouseEvent('mousemove', opts(y0 + Math.sign(dy || 1) * 8)),
        );
        const endY = y0 + dy;
        for (let i = 1; i <= steps; i += 1) {
          const y = y0 + (dy * i) / steps;
          win.dispatchEvent(new win.MouseEvent('mousemove', opts(y)));
        }
        win.dispatchEvent(new win.MouseEvent('mouseup', opts(endY, 0)));
      });
    });
}
