// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { CHART_LOAD_DEBUG_STORAGE_KEY } from '../../constants/storage-keys';
import { chartProbeEventGroup } from './event-groups';
import { formatChartLoadPayload } from './console-format';
import { isOtVerboseEnabled } from './ot-logger';
import { enableOtTiming, otConsoleWrite } from '../../logging';
import type { OtConsoleNamespace } from '../../logging';

export type OtPriceY = { from: number; to: number; span: number };

export type OtPriceLock = {
  locked: boolean;
  priceRangePerBar: number | null;
};

export type OtViewportTrigger = 'pan' | 'zoom' | 'autofit';

export interface OtPriceProbes {
  priceY: () => OtPriceY | null;
  priceLock: () => OtPriceLock | null;
  togglePriceLock: () => boolean;
  autofit: () => void;
  zoom: (factor?: number) => boolean;
  pan: (deltaBars?: number) => boolean;
  logViewportInteraction: (trigger: OtViewportTrigger) => void;
}

export type OtPaneY = { from: number; to: number; span: number };

export interface OtApi {
  dump: () => string;
  paneSnap: () => string;
  /** Live Y for one pane id, or map of all panes that expose yScale. */
  paneY: (paneId?: string) => OtPaneY | Record<string, OtPaneY> | null;
  priceY: () => OtPriceY | null;
  priceLock: () => OtPriceLock | null;
  /** Toggles Price Y lock; returns whether locked after the call. */
  togglePriceLock: () => boolean;
  autofit: () => void;
  enable: () => void;
  disable: () => void;
  verbose: () => void;
  /** Enable section timing logs (`ot:timing`) and settle summary. */
  timing: () => void;
  help: () => string;
  pan: (deltaBars?: number) => boolean;
  zoom: (factor?: number) => boolean;
  logViewportInteraction: (trigger: OtViewportTrigger) => void;
}

export interface OtNamespaceDeps {
  dump: () => string;
  snapPanes: () => unknown;
  enable: () => void;
  disable: () => void;
  setVerbose: (verbose: boolean) => void;
}

const HELP_TEXT = `window.__ot chart probes

  __ot.enable()     Collect dump events (quiet console)
  __ot.disable()    Stop collecting + turn off chart ot:* debug
  __ot.verbose()    Enable dump + ot:load|sync|viewport|paint|other
  __ot.timing()     Enable cyan/yellow section timers (setData / settle / …)
  __ot.dump()       JSON load dump (failed / events / eventOrder)
  __ot.paneSnap()   Live pane viewport snapshots (JSON)
  __ot.paneY(id?)   Live Y { from, to, span } for pane id, or all with yScale
  __ot.priceY()     Live Price Y { from, to, span }
  __ot.priceLock()  Live Price Y lock { locked, priceRangePerBar } | null
  __ot.togglePriceLock()  Toggle Price Y lock; returns locked
  __ot.autofit()    Auto-fit Price Y scale
  __ot.pan(delta?)  Shift Price logical range (default -5)
  __ot.zoom(factor?) Shrink/expand Price logical range (default 0.7)
  __ot.logViewportInteraction('pan'|'zoom'|'autofit')
  __ot.help()       This text

Dump before load: localStorage.setItem('${CHART_LOAD_DEBUG_STORAGE_KEY}','1')
Console (debug package): localStorage.debug = 'ot:*'
  ot:load|sync|viewport|paint  chart verbose
  ot:timing  section timers (or __ot.timing())
  ot:boot  ot:alert  ot:alert:audio  ot:pattern:turn  ot:pattern:export
`;

let deps: OtNamespaceDeps | null = null;
let priceProbes: OtPriceProbes | null = null;

/** Registers Price-pane probe callbacks used by `__ot.priceY` / lock / pan / zoom / autofit. */
export function registerPriceProbes(probes: OtPriceProbes): void {
  priceProbes = probes;
  refreshWindowBindings();
}

/** Installs `window.__ot` probe API. */
export function installOtNamespace(next: OtNamespaceDeps): void {
  deps = next;
  refreshWindowBindings();
}

/** Help string returned by __ot.help(). */
export function otHelpText(): string {
  return HELP_TEXT;
}

/** Writes one namespaced debug line for a diagnostics event. */
export function writeVerboseProbeConsole(
  event: string,
  seq: number,
  loadId: string,
  elapsedMs: number,
  payload?: Record<string, unknown>,
): void {
  if (!isOtVerboseEnabled()) {
    return;
  }
  const group = chartProbeEventGroup(event);
  const ns = `ot:${group}` as OtConsoleNamespace;
  const detail =
    payload != null ? formatChartLoadPayload(event, payload).join(' | ') : '';
  otConsoleWrite({
    ns,
    topic: event,
    ms: elapsedMs,
    kv: {
      seq,
      loadId,
      ...(detail ? { detail } : {}),
    },
  });
}

function refreshWindowBindings(): void {
  if (typeof window === 'undefined' || !deps) {
    return;
  }

  const api: OtApi = {
    dump: () => {
      if (!deps) {
        return '{}';
      }
      return deps.dump();
    },
    paneSnap: () => {
      if (!deps) {
        return '[]';
      }
      return JSON.stringify(deps.snapPanes());
    },
    paneY: (paneId?: string) => {
      if (!deps) {
        return null;
      }
      const snaps = deps.snapPanes() as Array<{
        paneId: string;
        yScale?: OtPaneY | null;
      }>;
      const byId: Record<string, OtPaneY> = {};
      for (const snap of snaps) {
        if (snap.yScale && snap.yScale.span > 0) {
          byId[snap.paneId] = snap.yScale;
        }
      }
      if (paneId == null || paneId === '') {
        return byId;
      }
      return byId[paneId] ?? null;
    },
    priceY: () => priceProbes?.priceY() ?? null,
    priceLock: () => priceProbes?.priceLock() ?? null,
    togglePriceLock: () => priceProbes?.togglePriceLock() ?? false,
    autofit: () => {
      priceProbes?.autofit();
    },
    enable: () => {
      deps?.enable();
    },
    disable: () => {
      deps?.disable();
    },
    verbose: () => {
      deps?.enable();
      deps?.setVerbose(true);
    },
    timing: () => {
      deps?.enable();
      enableOtTiming();
    },
    help: () => {
      const text = HELP_TEXT;
      console.log(text);
      return text;
    },
    pan: (deltaBars = -5) => priceProbes?.pan(deltaBars) ?? false,
    zoom: (factor = 0.7) => priceProbes?.zoom(factor) ?? false,
    logViewportInteraction: (trigger) => {
      priceProbes?.logViewportInteraction(trigger);
    },
  };

  (window as unknown as { __ot?: OtApi }).__ot = api;
}
