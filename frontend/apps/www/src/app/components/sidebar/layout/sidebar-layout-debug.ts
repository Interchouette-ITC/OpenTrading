// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { otConsoleWrite } from '../../../core/logging/ot-console';
import {
  DETAIL_PANEL_COLLAPSED_HEIGHT_REM,
  LAYOUT_REM_BASE_PX,
} from '../../../core/constants/first-load.defaults';
import {
  DETAIL_PANEL_EXPANDED_STORAGE_KEY,
  OB_LAYOUT_DEBUG_STORAGE_KEY,
  SIDEBAR_LAYOUT_DEBUG_STORAGE_KEY,
  WIDGETBAR_LAYOUT_STORAGE_KEY,
} from '../../../core/constants/storage-keys';
import type { ViewportOrientation } from '../../../core/shell/viewport-orientation.util';
import {
  CSS_DETAIL_HEIGHT,
  CSS_INFO_LEFTOVER,
  CSS_LIST_COMPRESS,
  CSS_LIST_CONTENT,
  CSS_LIST_LEFTOVER,
  CSS_OB_LEFTOVER,
  CSS_ORDERBOOK_SLOT,
  SEL_DETAIL_HEADER,
  SEL_WIDGET_DETAIL,
  SEL_WIDGET_OB,
  SEL_WIDGET_WATCHLIST,
  SEL_WIDGETBAR_INFO_LEFTOVER,
  SEL_WIDGETBAR_LIST_LEFTOVER,
  SEL_WIDGETBAR_OB_LEFTOVER,
} from './sidebar-layout.constants';
import { remRound2 } from './sidebar-layout-rem';

/** True when `open-trading.sidebar-layout-debug=1`. */
export function isInfoLayoutDebugEnabled(): boolean {
  if (typeof localStorage === 'undefined') {
    return false;
  }
  return localStorage.getItem(SIDEBAR_LAYOUT_DEBUG_STORAGE_KEY) === '1';
}

/** True when `open-trading.ob-layout-debug=1`. */
export function isObLayoutDebugEnabled(): boolean {
  if (typeof localStorage === 'undefined') {
    return false;
  }
  return localStorage.getItem(OB_LAYOUT_DEBUG_STORAGE_KEY) === '1';
}

/** Writes one `[ot:info-layout]` console line. */
export function writeInfoLayoutLine(
  topic: string,
  kvPairs: Record<string, unknown>,
  level: 'log' | 'warn' = 'log',
): void {
  otConsoleWrite({
    ns: 'ot:info-layout',
    topic,
    kv: kvPairs,
    level,
  });
}

/** Writes one `[ot:ob-layout]` console line. */
export function writeObLayoutLine(
  topic: string,
  kvPairs: Record<string, unknown>,
  level: 'log' | 'warn' = 'log',
): void {
  otConsoleWrite({
    ns: 'ot:ob-layout',
    topic,
    kv: kvPairs,
    level,
  });
}

/** Drag/debug timing deltas from gesture-start and previous log. */
export function layoutLogTiming(
  nowMs: number,
  startedAtMs: number | null,
  lastLogAtMs: number | null,
): {
  sinceDragStartMs: number | null;
  sincePrevLogMs: number | null;
} {
  const sinceDragStartMs =
    startedAtMs == null ? null : Math.max(0, nowMs - startedAtMs);
  const sincePrevLogMs =
    lastLogAtMs == null ? null : Math.max(0, nowMs - lastLogAtMs);
  return { sinceDragStartMs, sincePrevLogMs };
}

/** Public `window.__otSidebar` surface used by e2e and console dumps. */
export interface SidebarProbeApi {
  dump: () => string;
  help: () => string;
  log: (reason?: string) => void;
  logOb: (reason?: string) => void;
}

/** Window typing for the sidebar probe. */
export type OtSidebarWindow = Window & { __otSidebar?: SidebarProbeApi };

/** Minimal target for install/clear (full `Window` or a test stub). */
export type OtSidebarProbeTarget = {
  __otSidebar?: SidebarProbeApi;
};

/** Help text for `window.__otSidebar.help()`. */
export function sidebarProbeHelpText(): string {
  return [
    'window.__otSidebar.dump() — sidebar geometry + infoLayout + obLayout JSON',
    'window.__otSidebar.log() — console ot:info-layout snapshot',
    'window.__otSidebar.logOb() — console ot:ob-layout snapshot',
    `localStorage ${SIDEBAR_LAYOUT_DEBUG_STORAGE_KEY}=1 — Info layout + drag logs`,
    `localStorage ${OB_LAYOUT_DEBUG_STORAGE_KEY}=1 — OB layout + drag logs (blocked moves always warn)`,
  ].join('\n');
}

/** Installs `window.__otSidebar` (dump / help / log / logOb). */
export function installOtSidebarProbe(
  api: SidebarProbeApi,
  target: OtSidebarProbeTarget | null | undefined = typeof window !==
  'undefined'
    ? (window as OtSidebarWindow)
    : null,
): void {
  if (target == null) {
    return;
  }
  target.__otSidebar = api;
}

/** Removes `window.__otSidebar` when present. */
export function clearOtSidebarProbe(
  target: OtSidebarProbeTarget | null | undefined = typeof window !==
  'undefined'
    ? (window as OtSidebarWindow)
    : null,
): void {
  if (target == null || !target.__otSidebar) {
    return;
  }
  delete target.__otSidebar;
}

/** Timing values attached to layout console snapshots. */
export interface LayoutLogTimingValues {
  sinceDragStartMs: number | null;
  sincePrevLogMs: number | null;
}

/**
 * Writes detail `state` + `limits` console lines from an infoLayout snapshot.
 * `maxInfoTopPx` is supplied by the host (page geometry).
 */
export function writeInfoLayoutSnapshot(args: {
  reason: string;
  info: InfoLayoutDebug;
  timing: LayoutLogTimingValues;
  maxInfoTopPx: number | null;
  level?: 'log' | 'warn';
}): void {
  const { reason, info, timing } = args;
  const level = args.level ?? 'log';
  writeInfoLayoutLine(
    'state',
    {
      reason,
      expanded: info.detailExpanded,
      stuck: info.collapsedStuck,
      sinceDragStartMs: remRound2(timing.sinceDragStartMs),
      sincePrevLogMs: remRound2(timing.sincePrevLogMs),
      slotRem: remRound2(info.detailSlotRem),
      heightRem: remRound2(info.detailHeightRem),
      infoLeftoverRem: remRound2(info.infoLeftoverRem),
      contentFitRem: remRound2(info.contentFitRem),
      measuredContentRem: remRound2(info.measuredContentRem),
      infoTopPx: remRound2(info.infoTop),
      infoBottomPx: remRound2(info.infoBottom),
      pageBottomPx: remRound2(info.pageBottom),
      paintedHPx: remRound2(info.paintedInfoHeightPx),
      cssGap: info.cssInfoLeftover,
      cssHeight: info.cssDetailHeight,
    },
    level,
  );
  const contentFitRem = info.contentFitRem;
  const measuredContentRem = info.measuredContentRem;
  const gapMax = Math.max(0, contentFitRem - DETAIL_PANEL_COLLAPSED_HEIGHT_REM);
  const gap = info.infoLeftoverRem;
  const maxTop = args.maxInfoTopPx;
  const deltaFromMax =
    info.infoTop != null && maxTop != null ? info.infoTop - maxTop : null;
  if (!info.detailExpanded) {
    writeInfoLayoutLine(
      'limits',
      {
        reason,
        mode: 'collapsed',
        infoLeftoverRem: remRound2(gap),
        gapMaxRem: remRound2(gapMax),
        atGapMax: gap >= gapMax - 0.01,
        roomUpRem: remRound2(Math.max(0, gapMax - gap)),
        roomDownRem: remRound2(gap),
        heightRem: remRound2(info.detailHeightRem),
        contentFitRem: remRound2(contentFitRem),
        measuredContentRem: remRound2(measuredContentRem),
        slotRem: remRound2(info.detailSlotRem),
        heightBeforeCollapseRem: remRound2(info.detailHeightBeforeCollapseRem),
        infoTopPx: remRound2(info.infoTop),
        maxInfoTopPx: remRound2(maxTop),
        deltaFromMaxPx: remRound2(deltaFromMax),
        atYMax: deltaFromMax != null && Math.abs(deltaFromMax) < 2,
        pageBottomPx: remRound2(info.pageBottom),
        gapInfoToPageBottomPx: remRound2(info.gapInfoToPageBottomPx),
        paintedHPx: remRound2(info.paintedInfoHeightPx),
        cssGap: info.cssInfoLeftover,
        cssHeight: info.cssDetailHeight,
      },
      level,
    );
  } else {
    writeInfoLayoutLine(
      'limits',
      {
        reason,
        mode: 'expanded',
        heightRem: remRound2(info.detailHeightRem),
        contentFitRem: remRound2(contentFitRem),
        measuredContentRem: remRound2(measuredContentRem),
        slotRem: remRound2(info.detailSlotRem),
        infoTopPx: remRound2(info.infoTop),
        maxInfoTopPx: remRound2(maxTop),
        deltaFromMaxPx: remRound2(deltaFromMax),
        atYMax: deltaFromMax != null && Math.abs(deltaFromMax) < 2,
        pageBottomPx: remRound2(info.pageBottom),
        paintedHPx: remRound2(info.paintedInfoHeightPx),
        cssHeight: info.cssDetailHeight,
      },
      level,
    );
  }
}

/** Writes OB `state` + `geometry` console lines from an obLayout snapshot. */
export function writeObLayoutSnapshot(args: {
  reason: string;
  ob: ObLayoutDebug;
  timing: LayoutLogTimingValues;
}): void {
  const { reason, ob, timing } = args;
  writeObLayoutLine('state', {
    reason,
    orient: ob.orient,
    expanded: ob.orderBookExpanded,
    foldParked: ob.foldParked,
    sinceDragStartMs: remRound2(timing.sinceDragStartMs),
    sincePrevLogMs: remRound2(timing.sincePrevLogMs),
    obRem: remRound2(ob.orderbookHeightRem),
    slotRem: remRound2(ob.orderbookSlotRem),
    targetRem: remRound2(ob.orderbookHeightTargetRem),
    listLeftoverRem: remRound2(ob.listLeftoverRem),
    compressRem: remRound2(ob.listCompressRem),
    obLeftoverRem: remRound2(ob.obLeftoverRem),
    detailRem: remRound2(ob.detailHeightRem),
    detailExpanded: ob.detailExpanded,
    listContentRem: remRound2(ob.listContentRem),
    obTopPx: remRound2(ob.obTop),
    obBottomPx: remRound2(ob.obBottom),
    paintedHPx: remRound2(ob.paintedObHeightPx),
    infoTopPx: remRound2(ob.infoTop),
    cssSlot: ob.cssOrderbookSlot,
    cssListLeftover: ob.cssListLeftover,
    cssObLeftover: ob.cssObLeftover,
  });
  writeObLayoutLine('geometry', {
    reason,
    mode: ob.foldParked
      ? 'walls-fold'
      : ob.orderBookExpanded
        ? 'expanded'
        : 'collapsed',
    listBottomPx: remRound2(ob.listBottom),
    obTopPx: remRound2(ob.obTop),
    obBottomPx: remRound2(ob.obBottom),
    infoTopPx: remRound2(ob.infoTop),
    gapObToInfoPx: remRound2(ob.gapObToInfoPx),
    obLeftoverPaintedPx: remRound2(ob.obLeftoverPaintedPx),
    listLeftoverPaintedPx: remRound2(ob.listLeftoverPaintedPx),
    pageBottomPx: remRound2(ob.pageBottom),
  });
}

/** Rounds px for dump / probe fields (one decimal). */
export function roundDumpPx(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Rounds rem for dump / probe fields (two decimals). */
export function roundDumpRem(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Component-supplied rem signals + measures for probe dump builders.
 * DOM queries stay in the builders; the host only exposes live layout state.
 */
export interface SidebarDumpHost {
  pageEl(): HTMLElement | null;
  listLeftoverRem(): number;
  listCompressRem(): number;
  obLeftoverRem(): number;
  infoLeftoverRem(): number;
  listContentRem(): number;
  orderBookExpanded(): boolean;
  detailExpanded(): boolean;
  detailHeightRem(): number;
  detailSlotRem(): number;
  orderbookHeightRem(): number;
  orderbookSlotRem(): number;
  orderbookHeightTargetRem(): number | null;
  detailHeightBeforeCollapseRem(): number | null;
  lastOrientation(): ViewportOrientation;
  isOrderbookFoldParked(): boolean;
  isOrderbookWallsFloorHeld(): boolean;
  detailContentFitRem(page: HTMLElement | null): number;
  measureDetailContentRem(page: HTMLElement): number;
}

/** Collapsed-detail probe snapshot (`infoLayout` in dump). */
export interface InfoLayoutDebug {
  detailExpanded: boolean;
  detailHeightRem: number;
  detailSlotRem: number;
  infoLeftoverRem: number;
  detailHeightBeforeCollapseRem: number | null;
  contentFitRem: number;
  measuredContentRem: number;
  paintedInfoHeightPx: number;
  chromeHeightPx: number | null;
  infoLeftoverPaintedPx: number | null;
  collapsedChromePx: number;
  emptyBelowChromePx: number | null;
  infoTop: number | null;
  infoBottom: number | null;
  pageBottom: number | null;
  gapInfoToPageBottomPx: number | null;
  collapsedStuck: boolean;
  cssDetailHeight: string | null;
  cssInfoLeftover: string | null;
  storage: Record<string, unknown> | null;
}

/** OB / orientation probe snapshot (`obLayout` in dump). */
export interface ObLayoutDebug {
  orient: ViewportOrientation;
  orderBookExpanded: boolean;
  detailExpanded: boolean;
  foldParked: boolean;
  wallsFloorHeld: boolean;
  orderbookHeightRem: number;
  orderbookSlotRem: number;
  orderbookHeightTargetRem: number | null;
  listLeftoverRem: number;
  listCompressRem: number;
  listContentRem: number;
  obLeftoverRem: number;
  detailHeightRem: number;
  paintedObHeightPx: number | null;
  listBottom: number | null;
  obTop: number | null;
  obBottom: number | null;
  infoTop: number | null;
  pageBottom: number | null;
  gapObToInfoPx: number | null;
  obLeftoverPaintedPx: number | null;
  listLeftoverPaintedPx: number | null;
  cssOrderbookSlot: string | null;
  cssListLeftover: string | null;
  cssObLeftover: string | null;
}

function queryBox(page: HTMLElement | null, sel: string): DOMRect | null {
  const el = page?.querySelector(sel) as HTMLElement | null;
  return el?.getBoundingClientRect() ?? null;
}

function dumpBox(
  page: HTMLElement | null,
  sel: string,
): { top: number; bottom: number; height: number } | null {
  const r = queryBox(page, sel);
  if (!r) return null;
  return {
    top: roundDumpPx(r.top),
    bottom: roundDumpPx(r.bottom),
    height: roundDumpPx(r.height),
  };
}

function readDetailLayoutStorage(): Record<string, unknown> | null {
  if (typeof localStorage === 'undefined') {
    return null;
  }
  try {
    const raw = localStorage.getItem(WIDGETBAR_LAYOUT_STORAGE_KEY);
    const data = raw ? JSON.parse(raw) : null;
    const entry = Array.isArray(data?.widgets?.detail)
      ? data.widgets.detail.find((e: { id?: string }) =>
          e.id?.startsWith('detail.'),
        )
      : null;
    return {
      expandedKey: localStorage.getItem(DETAIL_PANEL_EXPANDED_STORAGE_KEY),
      heightRem: entry?.heightRem ?? null,
      infoLeftoverRem: entry?.infoLeftoverRem ?? null,
    };
  } catch {
    return { parseError: true };
  }
}

/** Builds the `infoLayout` probe object from host rem + page DOM. */
export function buildInfoLayoutDebug(host: SidebarDumpHost): InfoLayoutDebug {
  const page = host.pageEl();
  const detail = page?.querySelector(SEL_WIDGET_DETAIL) as HTMLElement | null;
  const chrome = page?.querySelector(SEL_DETAIL_HEADER) as HTMLElement | null;
  const infoLeftoverEl = page?.querySelector(
    SEL_WIDGETBAR_INFO_LEFTOVER,
  ) as HTMLElement | null;
  const remPx = LAYOUT_REM_BASE_PX;
  const collapsedChromePx = DETAIL_PANEL_COLLAPSED_HEIGHT_REM * remPx;
  const detailBox = detail?.getBoundingClientRect() ?? null;
  const chromeBox = chrome?.getBoundingClientRect() ?? null;
  const pageBox = page?.getBoundingClientRect() ?? null;
  const paintedH = detailBox?.height ?? 0;
  const expanded = host.detailExpanded();
  const collapsedStuck = !expanded && paintedH > collapsedChromePx + 8;
  return {
    detailExpanded: expanded,
    detailHeightRem: host.detailHeightRem(),
    detailSlotRem: host.detailSlotRem(),
    infoLeftoverRem: host.infoLeftoverRem(),
    detailHeightBeforeCollapseRem: host.detailHeightBeforeCollapseRem(),
    contentFitRem: roundDumpRem(host.detailContentFitRem(page)),
    measuredContentRem: page
      ? roundDumpRem(host.measureDetailContentRem(page))
      : 0,
    paintedInfoHeightPx: roundDumpPx(paintedH),
    chromeHeightPx: chromeBox ? roundDumpPx(chromeBox.height) : null,
    infoLeftoverPaintedPx: infoLeftoverEl
      ? roundDumpPx(infoLeftoverEl.getBoundingClientRect().height)
      : null,
    collapsedChromePx: roundDumpPx(collapsedChromePx),
    emptyBelowChromePx:
      detailBox && chromeBox
        ? roundDumpPx(detailBox.bottom - chromeBox.bottom)
        : null,
    infoTop: detailBox ? roundDumpPx(detailBox.top) : null,
    infoBottom: detailBox ? roundDumpPx(detailBox.bottom) : null,
    pageBottom: pageBox ? roundDumpPx(pageBox.bottom) : null,
    gapInfoToPageBottomPx:
      pageBox && detailBox
        ? roundDumpPx(pageBox.bottom - detailBox.bottom)
        : null,
    collapsedStuck,
    cssDetailHeight: page
      ? getComputedStyle(page).getPropertyValue(CSS_DETAIL_HEIGHT).trim()
      : null,
    cssInfoLeftover: page
      ? getComputedStyle(page).getPropertyValue(CSS_INFO_LEFTOVER).trim()
      : null,
    storage: readDetailLayoutStorage(),
  };
}

/** Builds the `obLayout` probe object from host rem + page DOM. */
export function buildObLayoutDebug(host: SidebarDumpHost): ObLayoutDebug {
  const page = host.pageEl();
  const cs = page ? getComputedStyle(page) : null;
  const listBox = queryBox(page, SEL_WIDGET_WATCHLIST);
  const obBox = queryBox(page, SEL_WIDGET_OB);
  const infoBox = queryBox(page, SEL_WIDGET_DETAIL);
  const obLeftoverBox = queryBox(page, SEL_WIDGETBAR_OB_LEFTOVER);
  const listLeftoverBox = queryBox(page, SEL_WIDGETBAR_LIST_LEFTOVER);
  const pageBox = page?.getBoundingClientRect() ?? null;
  const obTop = obBox?.top ?? null;
  const infoTop = infoBox?.top ?? null;
  return {
    orient: host.lastOrientation(),
    orderBookExpanded: host.orderBookExpanded(),
    detailExpanded: host.detailExpanded(),
    foldParked: host.isOrderbookFoldParked(),
    wallsFloorHeld: host.isOrderbookWallsFloorHeld(),
    orderbookHeightRem: host.orderbookHeightRem(),
    orderbookSlotRem: host.orderbookSlotRem(),
    orderbookHeightTargetRem: host.orderbookHeightTargetRem(),
    listLeftoverRem: host.listLeftoverRem(),
    listCompressRem: host.listCompressRem(),
    listContentRem: host.listContentRem(),
    obLeftoverRem: host.obLeftoverRem(),
    detailHeightRem: host.detailHeightRem(),
    paintedObHeightPx: obBox?.height ?? null,
    listBottom: listBox?.bottom ?? null,
    obTop,
    obBottom: obBox?.bottom ?? null,
    infoTop,
    pageBottom: pageBox?.bottom ?? null,
    gapObToInfoPx:
      obBox != null && infoTop != null ? infoTop - obBox.bottom : null,
    obLeftoverPaintedPx: obLeftoverBox?.height ?? null,
    listLeftoverPaintedPx: listLeftoverBox?.height ?? null,
    cssOrderbookSlot: cs?.getPropertyValue(CSS_ORDERBOOK_SLOT).trim() ?? null,
    cssListLeftover: cs?.getPropertyValue(CSS_LIST_LEFTOVER).trim() ?? null,
    cssObLeftover: cs?.getPropertyValue(CSS_OB_LEFTOVER).trim() ?? null,
  };
}

/** Full `__otSidebar.dump()` payload from host rem + page DOM. */
export interface SidebarDumpPayload {
  listBottom: number | null;
  obTop: number | null;
  obBottom: number | null;
  obHeight: number | null;
  infoTop: number | null;
  infoBottom: number | null;
  infoHeight: number | null;
  infoContentBottom: number | null;
  obContentBottom: number | null;
  obLeftover: { top: number; bottom: number; height: number } | null;
  infoLeftover: { top: number; bottom: number; height: number } | null;
  listLeftover: { top: number; bottom: number; height: number } | null;
  gapLastRowToWlBottom: number | null;
  listLeftoverRem: number;
  listCompressRem: number;
  obLeftoverRem: number;
  infoLeftoverRem: number;
  listContentRem: number;
  orderBookExpanded: boolean;
  detailExpanded: boolean;
  infoLayout: InfoLayoutDebug;
  obLayout: ObLayoutDebug;
  cssVars: {
    orderbookSlot: string;
    detailHeight: string;
    obLeftover: string;
    infoLeftover: string;
    listLeftover: string;
    listCompress: string;
    listContent: string;
  } | null;
}

/** Full `__otSidebar.dump()` payload from host rem + page DOM. */
export function collectSidebarDump(
  host: SidebarDumpHost,
): SidebarDumpPayload {
  const page = host.pageEl();
  const cs = page ? getComputedStyle(page) : null;
  const rows = page?.querySelectorAll('.watchlist__row-wrap');
  const last =
    rows && rows.length > 0
      ? (rows.item(rows.length - 1) as HTMLElement)
      : null;
  const wl = page?.querySelector(SEL_WIDGET_WATCHLIST) as HTMLElement | null;
  let gapLastRowToWlBottom: number | null = null;
  if (last && wl) {
    gapLastRowToWlBottom = roundDumpPx(
      wl.getBoundingClientRect().bottom - last.getBoundingClientRect().bottom,
    );
  }
  const ob = dumpBox(page, SEL_WIDGET_OB);
  const info = dumpBox(page, SEL_WIDGET_DETAIL);
  return {
    listBottom: dumpBox(page, SEL_WIDGET_WATCHLIST)?.bottom ?? null,
    obTop: ob?.top ?? null,
    obBottom: ob?.bottom ?? null,
    obHeight: ob?.height ?? null,
    infoTop: info?.top ?? null,
    infoBottom: info?.bottom ?? null,
    infoHeight: info?.height ?? null,
    infoContentBottom: (() => {
      const scroll = page?.querySelector(
        '.detail__scroll, .detail__performance, .performance-panel',
      ) as HTMLElement | null;
      const hostEl = page?.querySelector('app-detail') as HTMLElement | null;
      const el = scroll ?? hostEl;
      if (!el) return null;
      return roundDumpPx(el.getBoundingClientRect().bottom);
    })(),
    obContentBottom: (() => {
      const inner = page?.querySelector(
        '.order-book-panel__content-inner, .order-book-panel__body',
      ) as HTMLElement | null;
      if (!inner) return null;
      return roundDumpPx(inner.getBoundingClientRect().bottom);
    })(),
    obLeftover: dumpBox(page, SEL_WIDGETBAR_OB_LEFTOVER),
    infoLeftover: dumpBox(page, SEL_WIDGETBAR_INFO_LEFTOVER),
    listLeftover: dumpBox(page, SEL_WIDGETBAR_LIST_LEFTOVER),
    gapLastRowToWlBottom,
    listLeftoverRem: host.listLeftoverRem(),
    listCompressRem: host.listCompressRem(),
    obLeftoverRem: host.obLeftoverRem(),
    infoLeftoverRem: host.infoLeftoverRem(),
    listContentRem: host.listContentRem(),
    orderBookExpanded: host.orderBookExpanded(),
    detailExpanded: host.detailExpanded(),
    infoLayout: buildInfoLayoutDebug(host),
    obLayout: buildObLayoutDebug(host),
    cssVars: cs
      ? {
          orderbookSlot: cs.getPropertyValue(CSS_ORDERBOOK_SLOT).trim(),
          detailHeight: cs.getPropertyValue(CSS_DETAIL_HEIGHT).trim(),
          obLeftover: cs.getPropertyValue(CSS_OB_LEFTOVER).trim(),
          infoLeftover: cs.getPropertyValue(CSS_INFO_LEFTOVER).trim(),
          listLeftover: cs.getPropertyValue(CSS_LIST_LEFTOVER).trim(),
          listCompress: cs.getPropertyValue(CSS_LIST_COMPRESS).trim(),
          listContent: cs.getPropertyValue(CSS_LIST_CONTENT).trim(),
        }
      : null,
  };
}
