// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

export type ChartLoadDump = {
  loadId?: string;
  failed: boolean;
  failureReason: string | null;
  events: Array<{
    event: string;
    t?: number;
    loadId?: string;
    payload?: Record<string, unknown>;
  }>;
};

export type ChartPaneSnap = {
  paneId: string;
  candleCount: number;
  seriesLength: number | null;
  logicalRange: { from: number; to: number } | null;
  timeRange: { from: number; to: number } | null;
  yScale?: { from: number; to: number; span: number } | null;
  visibleDataY?: { min: number; max: number } | null;
};

/** Toolbar intervals with Candles load tokens (API interval in loadId). */
export const CANDLES_TOOLBAR_INTERVALS: readonly {
  aria: string;
  name: string;
  loadToken: string;
}[] = [
  { aria: '1 minute', name: '1m', loadToken: ':1m:' },
  { aria: '3 minutes', name: '3m', loadToken: ':3m:' },
  { aria: '5 minutes', name: '5m', loadToken: ':5m:' },
  { aria: '15 minutes', name: '15m', loadToken: ':15m:' },
  { aria: '30 minutes', name: '30m', loadToken: ':30m:' },
  { aria: '1 hour', name: '1h', loadToken: ':1h:' },
  { aria: '2 hours', name: '2h', loadToken: ':2h:' },
  { aria: '4 hours', name: '4h', loadToken: ':4h:' },
  { aria: '8 hours', name: '8h', loadToken: ':8h:' },
  { aria: '12 hours', name: '12h', loadToken: ':12h:' },
  { aria: '1 day', name: '1d', loadToken: ':1d:' },
  { aria: '1 week', name: '1w', loadToken: ':1w:' },
  { aria: '1 month', name: '1M', loadToken: ':1M:' },
  { aria: '3 months', name: '3M', loadToken: ':3M:' },
];

const VOLATILE_PAYLOAD_KEYS = new Set([
  't',
  'seq',
  'loadId',
  'seriesKey',
  'loadStartedAt',
  'candleCount',
  'seriesLength',
  'wickHigh',
  'wickLow',
  'bodyHigh',
  'bodyLow',
  'upCount',
  'downCount',
  'flatCount',
  'firstTime',
  'lastTime',
  'scaleYFrom',
  'scaleYTo',
  'scaleYSpan',
  'paneSnapshots',
  'readyPaneIds',
  'expectedPaneIds',
  'publishedRange',
  'sharedPeriod',
  'sealedAxisLabels',
  'commitCount',
  'syncResumeCount',
  'settleAttemptCount',
  'timingMs',
]);

/** Matches `CHART_RIGHT_OFFSET_BARS` in www chart.constants. */
export const CHART_RIGHT_OFFSET_BARS = 10;

type OtPriceLock = {
  locked: boolean;
  priceRangePerBar: number | null;
};

type OtWindow = Window & {
  __ot?: {
    dump: () => string;
    paneSnap: () => string;
    paneY?: (
      paneId?: string,
    ) =>
      | { from: number; to: number; span: number }
      | Record<string, { from: number; to: number; span: number }>
      | null;
    priceY: () => {
      from: number;
      to: number;
      span: number;
    } | null;
    priceLock: () => OtPriceLock | null;
    togglePriceLock?: () => boolean;
    pan: (deltaBars?: number) => boolean;
    logViewportInteraction: (trigger: 'pan' | 'zoom' | 'autofit') => void;
  };
};

/** Returns `window.__ot` or fails the assertion. */
export function readOt(win: Window): NonNullable<OtWindow['__ot']> {
  const ot = (win as OtWindow).__ot;
  expect(ot, 'window.__ot').to.exist;
  expect(ot!.dump, '__ot.dump').to.be.a('function');
  return ot!;
}

export function readChartLoadDump(win: Window): ChartLoadDump {
  return JSON.parse(readOt(win).dump()) as ChartLoadDump;
}

export function asStringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

/** Strips volatile fields for golden dump comparison. */
export function normalizeDumpEvents(
  events: ChartLoadDump['events'],
  allowlist: readonly string[],
): Array<{ event: string; payload: Record<string, unknown> }> {
  const allowed = new Set(allowlist);
  return events
    .filter((event) => allowed.has(event.event))
    .map((event) => {
      const payload: Record<string, unknown> = {};
      const raw = event.payload ?? {};
      for (const [key, value] of Object.entries(raw)) {
        if (VOLATILE_PAYLOAD_KEYS.has(key)) {
          continue;
        }
        payload[key] = value;
      }
      return { event: event.event, payload };
    });
}

export function latestEventPayload(
  dump: ChartLoadDump,
  eventName: string,
): Record<string, unknown> {
  const events = dump.events.filter((event) => event.event === eventName);
  expect(events.length, eventName).to.be.greaterThan(0);
  return events[events.length - 1]!.payload ?? {};
}

export function waitLoadSettled(
  loadToken: string,
  label: string,
  timeoutMs = 45_000,
): void {
  cy.window({ timeout: timeoutMs }).should((win) => {
    const dump = readChartLoadDump(win);
    expect(dump.failed, dump.failureReason ?? `${label} load failed`).to.eq(
      false,
    );
    expect(
      dump.events.some(
        (event) =>
          event.event === 'load_settled' &&
          typeof event.loadId === 'string' &&
          event.loadId.includes(loadToken),
      ),
      `${label}: load_settled for ${loadToken}`,
    ).to.eq(true);
  });
}

/** Max rAF settle attempts (must match chart-load.constants). */
export const CHART_LOAD_SETTLE_MAX_ATTEMPTS = 16;

/** Asserts settleAttemptCount bound + exactly one sync_resume for the latest settle. */
export function assertLoadSettleTiming(
  win: Window,
  label: string,
  loadToken?: string,
): void {
  const dump = readChartLoadDump(win);
  const settled = dump.events.filter((event) => {
    if (event.event !== 'load_settled') {
      return false;
    }
    if (!loadToken) {
      return true;
    }
    return typeof event.loadId === 'string' && event.loadId.includes(loadToken);
  });
  expect(settled.length, `${label} load_settled`).to.be.greaterThan(0);
  const last = settled[settled.length - 1]!;
  const attempts = Number(last.payload?.['settleAttemptCount'] ?? 0);
  expect(attempts, `${label} settleAttemptCount`).to.be.at.most(
    CHART_LOAD_SETTLE_MAX_ATTEMPTS,
  );
  const timing = last.payload?.['timingMs'] as
    | {
        startToCommit?: number | null;
        commitToSettled?: number | null;
        startToSettled?: number | null;
      }
    | undefined;
  expect(timing, `${label} timingMs`).to.exist;
  expect(
    Number(timing?.startToSettled ?? -1),
    `${label} startToSettled`,
  ).to.be.at.least(0);

  const loadId = last.loadId;
  const resumes = dump.events.filter(
    (event) =>
      event.event === 'sync_resume' &&
      (loadId == null || event.loadId === loadId),
  );
  expect(resumes.length, `${label} sync_resume count`).to.eq(1);
}

/** Counts pane_destroy events in the current dump (optionally for a loadId). */
export function countPaneDestroyEvents(
  dump: ChartLoadDump,
  loadId?: string,
): number {
  return dump.events.filter(
    (event) =>
      event.event === 'pane_destroy' &&
      (loadId == null || event.loadId === loadId),
  ).length;
}

export function selectPriceCandleMode(aria: string): void {
  cy.get(
    '[role="radiogroup"][aria-label="Price candle style"] [role="radio"][aria-label="' +
      aria +
      '"]',
  ).click({ force: true });
  cy.get(
    '[role="radiogroup"][aria-label="Price candle style"] [role="radio"][aria-label="' +
      aria +
      '"][aria-checked="true"]',
    { timeout: 10_000 },
  );
}

export function selectChartInterval(aria: string): void {
  cy.get(`[role="radio"][aria-label="${aria}"]`).should(
    'not.have.attr',
    'aria-disabled',
    'true',
  );
  cy.get(`[role="radio"][aria-label="${aria}"]`).click({ force: true });
  cy.get(`[role="radio"][aria-label="${aria}"][aria-checked="true"]`, {
    timeout: 10_000,
  });
}

/** Opens the Price chart Y-axis scale context menu. */
export function openPriceYAxisMenu(): void {
  cy.get('app-price-chart')
    .first()
    .find('.price-chart__container')
    .should('be.visible')
    .then(($el) => {
      const width = $el[0]!.getBoundingClientRect().width;
      cy.wrap($el).rightclick(width - 10, 40, { force: true });
    });
}

export function readPaneSnaps(win: Window): ChartPaneSnap[] {
  return JSON.parse(readOt(win).paneSnap()) as ChartPaneSnap[];
}

export function readPricePane(win: Window): ChartPaneSnap {
  const price = readPaneSnaps(win).find((pane) => pane.paneId === '0::price');
  expect(price, '0::price pane').to.exist;
  return price!;
}

export function readPriceLiveY(win: Window): {
  from: number;
  to: number;
  span: number;
} {
  const live = readOt(win).priceY();
  expect(live, 'live Y').to.not.eq(null);
  return live!;
}

/** Finds a registered pane snap whose id contains the token (e.g. `::volume`). */
export function readPaneSnapByToken(
  win: Window,
  paneToken: string,
): ChartPaneSnap {
  const pane = readPaneSnaps(win).find((snap) =>
    snap.paneId.includes(paneToken),
  );
  expect(pane, `paneSnap for ${paneToken}`).to.exist;
  return pane!;
}

/** Live Y for a pane token via `__ot.paneY` (pan-stability checks). */
export function readPaneYByToken(
  win: Window,
  paneToken: string,
): { from: number; to: number; span: number } {
  const ot = readOt(win);
  expect(ot.paneY, '__ot.paneY').to.be.a('function');
  const all = ot.paneY!() as Record<
    string,
    { from: number; to: number; span: number }
  >;
  const entry = Object.entries(all).find(([paneId]) =>
    paneId.includes(paneToken),
  );
  expect(entry, `paneY for ${paneToken}`).to.exist;
  expect(entry![1].span, `${paneToken} Y span`).to.be.greaterThan(0);
  return entry![1];
}

/**
 * Asserts pane Y covers visible-window series data (policy autofit),
 * not merely span > 0.
 */
export function assertPaneAutofitCoversVisible(
  win: Window,
  paneToken: string,
  label: string,
): void {
  const pane = readPaneSnapByToken(win, paneToken);
  const y = pane.yScale;
  expect(y, `${label} ${paneToken} yScale`).to.exist;
  expect(y!.span, `${label} ${paneToken} Y span`).to.be.greaterThan(0);
  const data = pane.visibleDataY;
  expect(data, `${label} ${paneToken} visibleDataY`).to.exist;
  expect(
    Number.isFinite(data!.min) && Number.isFinite(data!.max),
    `${label} ${paneToken} visibleDataY finite`,
  ).to.eq(true);
  expect(data!.max, `${label} ${paneToken} data max >= min`).to.be.at.least(
    data!.min,
  );
  expect(
    y!.from <= data!.min && y!.to >= data!.max,
    `${label} ${paneToken} Y covers visible data (Y=${y!.from}..${y!.to} data=${data!.min}..${data!.max})`,
  ).to.eq(true);
}

/** Asserts Price + Volume (+ optional MACD) policy Y covers visible data. */
export function assertPolicyYAcrossPanes(
  win: Window,
  label: string,
  opts: { includeMacd?: boolean } = {},
): void {
  expect(readPriceLiveY(win).span, `${label} Price Y`).to.be.greaterThan(0);
  assertPaneAutofitCoversVisible(win, '::volume', label);
  if (opts.includeMacd) {
    assertPaneAutofitCoversVisible(win, '::macd', label);
  }
}

export function readPriceLock(win: Window): OtPriceLock {
  const lock = readOt(win).priceLock();
  expect(lock, 'live priceLock').to.not.eq(null);
  return lock!;
}

export type PriceViewportNearOpts = {
  logicalSlack: number;
  timeSlackSec: number;
};

/** Asserts Price logical + time ranges stay within slack of a prior snapshot. */
export function assertPriceViewportNear(
  before: ChartPaneSnap,
  after: ChartPaneSnap,
  opts: PriceViewportNearOpts,
  label = 'Price viewport',
): void {
  expect(before.logicalRange, `${label} before logicalRange`).to.exist;
  expect(after.logicalRange, `${label} after logicalRange`).to.exist;
  expect(before.timeRange, `${label} before timeRange`).to.exist;
  expect(after.timeRange, `${label} after timeRange`).to.exist;
  expect(
    Math.abs(after.logicalRange!.from - before.logicalRange!.from),
    `${label} logical from`,
  ).to.be.at.most(opts.logicalSlack);
  expect(
    Math.abs(after.logicalRange!.to - before.logicalRange!.to),
    `${label} logical to`,
  ).to.be.at.most(opts.logicalSlack);
  expect(
    Math.abs(Number(after.timeRange!.from) - Number(before.timeRange!.from)),
    `${label} time from`,
  ).to.be.at.most(opts.timeSlackSec);
  expect(
    Math.abs(Number(after.timeRange!.to) - Number(before.timeRange!.to)),
    `${label} time to`,
  ).to.be.at.most(opts.timeSlackSec);
}

export type LiveEdgeOrHistoricalCarryOpts = {
  expectLiveEdge: boolean;
  beforeTime?: { from: number; to: number };
  rightOffsetBars?: number;
  logicalSlack?: number;
  timeSlackSec?: number;
};

/**
 * Asserts live-edge pin (`RIGHT_OFFSET`) or historical time carry after a switch.
 */
export function assertLiveEdgeOrHistoricalCarry(
  price: ChartPaneSnap,
  opts: LiveEdgeOrHistoricalCarryOpts,
  label = 'Price carry',
): void {
  const rightOffset = opts.rightOffsetBars ?? CHART_RIGHT_OFFSET_BARS;
  const logicalSlack = opts.logicalSlack ?? 0.5;
  const timeSlackSec = opts.timeSlackSec ?? 1;
  if (opts.expectLiveEdge) {
    expect(
      isPricePaneNearLiveEdge(price, rightOffset, logicalSlack),
      `${label} live edge (to=${price.logicalRange?.to}, expected=${
        (price.candleCount ?? 0) - 1 + rightOffset
      })`,
    ).to.eq(true);
    return;
  }
  expect(
    isPricePaneNearLiveEdge(price, rightOffset, logicalSlack),
    `${label} must not snap to live edge`,
  ).to.eq(false);
  expect(opts.beforeTime, `${label} beforeTime`).to.exist;
  expect(price.timeRange, `${label} timeRange`).to.exist;
  expect(
    Math.abs(Number(price.timeRange!.from) - opts.beforeTime!.from),
    `${label} historical time from`,
  ).to.be.at.most(timeSlackSec);
  expect(
    Math.abs(Number(price.timeRange!.to) - opts.beforeTime!.to),
    `${label} historical time to`,
  ).to.be.at.most(timeSlackSec);
}

/**
 * Asserts live Price Y has a positive span and overlaps paint-seal wick
 * envelope (visible autofit need not cover full-history wicks).
 */
export function assertAutofitYCoversVisible(
  win: Window,
  label = 'autofit Y',
  sealEvent: 'candle_paint_seal' | 'ah_paint_seal' = 'candle_paint_seal',
): void {
  const live = readPriceLiveY(win);
  expect(live.span, `${label} Y span`).to.be.greaterThan(0);
  const seal = latestEventPayload(readChartLoadDump(win), sealEvent);
  const wickHigh = Number(seal['wickHigh'] ?? NaN);
  const wickLow = Number(seal['wickLow'] ?? NaN);
  expect(Number.isFinite(wickHigh), `${label} wickHigh`).to.eq(true);
  expect(Number.isFinite(wickLow), `${label} wickLow`).to.eq(true);
  expect(wickHigh, `${label} wickHigh > wickLow`).to.be.greaterThan(wickLow);
  expect(
    live.from <= wickHigh && live.to >= wickLow,
    `${label} Y overlaps wick envelope (from=${live.from} to=${live.to} wick=${wickLow}..${wickHigh})`,
  ).to.eq(true);
}

/** Asserts a viewport-carry dump event was logged for the latest load. */
export function assertViewportCarryDumpEvent(
  dump: ChartLoadDump,
  kind: 'live_edge' | 'time',
  label = 'viewport carry',
): void {
  const eventName =
    kind === 'live_edge'
      ? 'sync_viewport_carry_live_edge'
      : 'sync_viewport_carry_time';
  const events = dump.events.filter((event) => event.event === eventName);
  expect(events.length, `${label} ${eventName}`).to.be.greaterThan(0);
}

/** Asserts Candles paint seal + Price placement after settle. */
export function assertCandlesSettledPlacement(
  win: Window,
  label: string,
): void {
  const dump = readChartLoadDump(win);
  expect(dump.failed, dump.failureReason ?? label).to.eq(false);
  const seal = latestEventPayload(dump, 'candle_paint_seal');
  expect(seal['mode'], `${label} mode`).to.eq('candles');
  expect(seal['event'], `${label} event`).to.eq('candle_paint_seal');
  const candleCount = Number(seal['candleCount'] ?? 0);
  expect(candleCount, `${label} candleCount`).to.be.greaterThan(0);
  expect(Number(seal['seriesLength'] ?? 0), `${label} seriesLength`).to.eq(
    candleCount,
  );
  expect(Number(seal['wickHigh'] ?? 0), `${label} wickHigh`).to.be.greaterThan(
    Number(seal['wickLow'] ?? 0),
  );

  const price = readPricePane(win);
  expect(price.candleCount, `${label} pane candleCount`).to.be.greaterThan(0);
  expect(price.seriesLength, `${label} pane seriesLength`).to.eq(
    price.candleCount,
  );
  expect(price.logicalRange, `${label} logicalRange`).to.exist;
  expect(
    Number.isFinite(price.logicalRange!.from),
    `${label} logical from finite`,
  ).to.eq(true);
  expect(
    Number.isFinite(price.logicalRange!.to),
    `${label} logical to finite`,
  ).to.eq(true);
  expect(
    price.logicalRange!.to - price.logicalRange!.from,
    `${label} logical span`,
  ).to.be.greaterThan(0);
  expect(price.timeRange, `${label} timeRange`).to.exist;
  expect(Number(price.timeRange!.from), `${label} time from`).to.be.greaterThan(
    0,
  );
  expect(Number(price.timeRange!.to), `${label} time to`).to.be.greaterThan(
    Number(price.timeRange!.from),
  );

  const live = readPriceLiveY(win);
  expect(live.span, `${label} Y span`).to.be.greaterThan(0);

  assertSettledSharedPeriod(win, label);
}

const SHARED_PERIOD_SLACK_SEC = 1;

type SettledSharedPeriod = { from: number; to: number };

/** Latest load_settled sharedPeriod for loadToken (or most recent if omitted). */
export function latestSettledSharedPeriod(
  dump: ChartLoadDump,
  loadToken?: string,
): SettledSharedPeriod {
  const events = dump.events.filter((event) => {
    if (event.event !== 'load_settled') {
      return false;
    }
    if (loadToken == null) {
      return true;
    }
    return typeof event.loadId === 'string' && event.loadId.includes(loadToken);
  });
  expect(
    events.length,
    `load_settled${loadToken ? ` ${loadToken}` : ''}`,
  ).to.be.greaterThan(0);
  const payload = events[events.length - 1]!.payload ?? {};
  const shared = payload['sharedPeriod'] as
    | SettledSharedPeriod
    | null
    | undefined;
  expect(shared, 'sharedPeriod').to.exist;
  expect(Number(shared!.from), 'sharedPeriod.from').to.be.greaterThan(0);
  expect(Number(shared!.to), 'sharedPeriod.to').to.be.greaterThan(
    Number(shared!.from),
  );
  return { from: Number(shared!.from), to: Number(shared!.to) };
}

/**
 * Asserts load_settled sharedPeriod exists and Price/Pattern/indicator
 * panes share that UTC window (from dump paneSnapshots + live snaps).
 */
export function assertSettledSharedPeriod(
  win: Window,
  label: string,
  loadToken?: string,
): void {
  const dump = readChartLoadDump(win);
  const shared = latestSettledSharedPeriod(dump, loadToken);
  const settledEvents = dump.events.filter((event) => {
    if (event.event !== 'load_settled') {
      return false;
    }
    if (loadToken == null) {
      return true;
    }
    return typeof event.loadId === 'string' && event.loadId.includes(loadToken);
  });
  const payload = settledEvents[settledEvents.length - 1]!.payload ?? {};
  const snaps = Array.isArray(payload['paneSnapshots'])
    ? (payload['paneSnapshots'] as ChartPaneSnap[])
    : [];
  expect(snaps.length, `${label} paneSnapshots`).to.be.greaterThan(0);
  for (const pane of snaps) {
    if (!pane.timeRange) {
      continue;
    }
    expect(
      Math.abs(Number(pane.timeRange.from) - shared.from),
      `${label} ${pane.paneId} dump time from vs sharedPeriod`,
    ).to.be.at.most(SHARED_PERIOD_SLACK_SEC);
    expect(
      Math.abs(Number(pane.timeRange.to) - shared.to),
      `${label} ${pane.paneId} dump time to vs sharedPeriod`,
    ).to.be.at.most(SHARED_PERIOD_SLACK_SEC);
  }

  const livePanes = readPaneSnaps(win).filter((pane) => pane.timeRange != null);
  expect(
    livePanes.length,
    `${label} live panes with timeRange`,
  ).to.be.greaterThan(1);
  for (const pane of livePanes) {
    expect(
      Math.abs(Number(pane.timeRange!.from) - shared.from),
      `${label} ${pane.paneId} live time from vs sharedPeriod`,
    ).to.be.at.most(SHARED_PERIOD_SLACK_SEC);
    expect(
      Math.abs(Number(pane.timeRange!.to) - shared.to),
      `${label} ${pane.paneId} live time to vs sharedPeriod`,
    ).to.be.at.most(SHARED_PERIOD_SLACK_SEC);
  }
}

/** True when logical `to` is at/near lastIndex + rightOffset (live edge). */
export function isPricePaneNearLiveEdge(
  pane: ChartPaneSnap,
  rightOffsetBars: number,
  slack = 0.5,
): boolean {
  if (!pane.logicalRange || pane.candleCount <= 0) {
    return false;
  }
  const expectedTo = pane.candleCount - 1 + rightOffsetBars;
  return Math.abs(pane.logicalRange.to - expectedTo) <= slack;
}

export function assertDumpGolden(
  win: Window,
  goldenName: string,
  allowlist: readonly string[],
): void {
  const dump = readChartLoadDump(win);
  expect(dump.failed, dump.failureReason ?? 'dump failed').to.eq(false);
  const normalized = normalizeDumpEvents(dump.events, allowlist);
  cy.readFile(`src/goldens/${goldenName}.json`).then((golden) => {
    const byEvent = new Map<string, Record<string, unknown>>();
    for (const item of normalized) {
      byEvent.set(item.event, item.payload);
    }
    const expected = golden as Record<string, Record<string, unknown>>;
    for (const [eventName, expectedPayload] of Object.entries(expected)) {
      expect(byEvent.has(eventName), `golden event ${eventName}`).to.eq(true);
      const actual = byEvent.get(eventName)!;
      for (const [key, value] of Object.entries(expectedPayload)) {
        expect(actual[key], `${eventName}.${key}`).to.deep.equal(value);
      }
    }
  });
}
