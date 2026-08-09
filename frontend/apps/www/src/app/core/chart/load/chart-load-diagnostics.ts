// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { ChartViewportSnapshot } from './chart-load-diagnostics-snapshot';
import {
  disableOtVerbose,
  enableOtVerbose,
  installOtNamespace,
  otLog,
  writeVerboseProbeConsole,
} from '../probes';
import { otConsoleWrite } from '../../logging/ot-console';
import {
  enableOtTiming,
  disableOtTiming,
  isOtTimingEnabled,
  otTimingBeginLoad,
  otTimingEnd,
  otTimingMark,
  otTimingNote,
  otTimingSummary,
} from '../../logging';

export interface ChartLoadEvent {
  /** Monotonic event index within the current load (1-based). */
  seq: number;
  /** Elapsed ms since load_start (debug only; strip from goldens). */
  t: number;
  event: string;
  loadId: string;
  payload?: Record<string, unknown>;
}

export interface ChartLoadVerdict {
  failed: boolean;
  failureReason: string | null;
  cause: string | null;
}

export interface ChartLoadDump {
  loadId: string;
  /** Ordered event names for the current load (stable; no wall-clock). */
  eventOrder: string[];
  events: ChartLoadEvent[];
  failed: boolean;
  failureReason: string | null;
  cause: string | null;
}

interface ChartLoadDiagnosticsState {
  enabled: boolean;
  verbose: boolean;
  loadId: string;
  loadStartedAt: number;
  events: ChartLoadEvent[];
  eventSeq: number;
  loadGeneration: number;
  paneSnapProvider: (() => ChartViewportSnapshot[]) | null;
}

const state: ChartLoadDiagnosticsState = {
  enabled: false,
  verbose: false,
  loadId: '',
  loadStartedAt: 0,
  events: [],
  eventSeq: 0,
  loadGeneration: 0,
  paneSnapProvider: null,
};

const QUIET_EVENTS = new Set([
  'live_tick_pane_ready',
  'live_tick_sync_ok',
  'live_pane_apply',
  'pane_setdata_before',
  'pane_setdata_after',
  'candles_received',
  'live_tick_ingress',
]);

function analyzeLoadVerdict(events: ChartLoadEvent[]): ChartLoadVerdict {
  let syncResumeCount = 0;
  let commitCount = 0;
  let settled = false;

  for (const e of events) {
    if (e.event === 'sync_resume') {
      syncResumeCount += 1;
    }
    if (e.event === 'load_commit') {
      commitCount += 1;
    }
    if (e.event === 'load_settled') {
      settled = true;
    }
  }

  if (syncResumeCount > 1) {
    return {
      failed: true,
      failureReason: `sync resumed ${syncResumeCount} times during load`,
      cause: 'multiple_sync_resume',
    };
  }

  if (commitCount > 1) {
    return {
      failed: true,
      failureReason: `initial load committed ${commitCount} times`,
      cause: 'multiple_load_commit',
    };
  }

  if (!settled) {
    return {
      failed: true,
      failureReason: 'load never reached settled barrier',
      cause: 'load_not_settled',
    };
  }

  return { failed: false, failureReason: null, cause: null };
}

/** Plain module used by chart services without requiring Angular DI. */
export const chartLoadDiagnostics = {
  configure(options: { enabled: boolean; verbose?: boolean }): void {
    state.enabled = options.enabled;
    if (options.verbose !== undefined) {
      state.verbose = options.verbose;
    }
    if (!options.enabled) {
      state.verbose = false;
      disableOtTiming();
      state.events = [];
      state.eventSeq = 0;
      state.loadId = '';
      state.loadStartedAt = 0;
    } else {
      // Dump on ⇒ also collect cyan/yellow section timers.
      enableOtTiming();
    }
    if (state.verbose) {
      enableOtVerbose();
    } else {
      disableOtVerbose();
    }
    this.installWindowDump();
  },

  setVerbose(verbose: boolean): void {
    state.verbose = verbose;
    if (verbose) {
      enableOtVerbose();
    } else {
      disableOtVerbose();
    }
  },

  isEnabled(): boolean {
    return state.enabled;
  },

  isVerbose(): boolean {
    return state.verbose;
  },

  /** Elapsed ms since load_start (0 when no active load). */
  elapsedMs(): number {
    if (!state.loadStartedAt) {
      return 0;
    }
    return Math.round(performance.now() - state.loadStartedAt);
  },

  beginLoad(params: {
    symbol: string;
    exchangeId: number;
    interval: string;
    loadKey: string;
    effectGeneration: number;
    supersededLoadId?: string;
  }): string {
    if (!state.enabled) {
      return '';
    }
    state.loadGeneration += 1;
    // Stable id: loadKey + generation (no Date.now wall-clock).
    const loadId = `${params.loadKey}:g${state.loadGeneration}`;
    state.loadId = loadId;
    state.loadStartedAt = performance.now();
    state.events = [];
    state.eventSeq = 0;
    otTimingBeginLoad(loadId);
    otTimingMark('wait_ohlc', 'wait_ohlc_feed');
    this.log('load_start', {
      symbol: params.symbol,
      exchangeId: params.exchangeId,
      interval: params.interval,
      loadKey: params.loadKey,
      effectGeneration: params.effectGeneration,
      loadGeneration: state.loadGeneration,
      supersededLoadId: params.supersededLoadId ?? null,
    });
    return loadId;
  },

  log(event: string, payload?: Record<string, unknown>): void {
    if (!state.enabled) {
      return;
    }
    if (!state.verbose && QUIET_EVENTS.has(event)) {
      if (isOtTimingEnabled()) {
        this.emitTimingForEvent(
          event,
          state.loadStartedAt
            ? Math.round(performance.now() - state.loadStartedAt)
            : 0,
          payload,
        );
      }
      return;
    }
    if (
      !state.verbose &&
      event === 'live_tick_barrier_wait' &&
      typeof payload?.['attempt'] === 'number' &&
      payload['attempt'] <= 1
    ) {
      return;
    }
    state.eventSeq += 1;
    const entry: ChartLoadEvent = {
      seq: state.eventSeq,
      t: state.loadStartedAt
        ? Math.round(performance.now() - state.loadStartedAt)
        : 0,
      event,
      loadId: state.loadId || 'live',
      payload,
    };
    state.events.push(entry);

    if (isOtTimingEnabled()) {
      this.emitTimingForEvent(event, entry.t, payload);
    }

    if (state.verbose) {
      writeVerboseProbeConsole(
        event,
        entry.seq,
        entry.loadId,
        entry.t,
        payload,
      );
    } else if (
      event === 'live_tick_sync_check' &&
      payload?.['misaligned'] === true
    ) {
      otConsoleWrite({
        ns: 'ot:sync',
        topic: 'SYNC-FAIL',
        ms: entry.t,
        kv: { reason: 'tick sync failed' },
        level: 'warn',
      });
    }
  },

  emitTimingForEvent(
    event: string,
    sinceLoadMs: number,
    payload?: Record<string, unknown>,
  ): void {
    if (event === 'candles_received') {
      otTimingEnd('wait_ohlc', 'wait_ohlc_feed', {
        source: payload?.['source'],
        count: payload?.['count'],
      });
      otTimingMark('coalesce', 'coalesce_to_commit');
      otTimingNote('ohlc_snapshot', {
        sinceLoadMs,
        source: payload?.['source'],
        count: payload?.['count'],
      });
      return;
    }
    if (event === 'load_commit') {
      otTimingEnd('coalesce', 'coalesce_to_commit', {
        source: payload?.['source'],
        count: payload?.['count'],
      });
      otTimingMark('paint_and_settle', 'paint_and_settle');
      otTimingNote('load_commit', {
        sinceLoadMs,
        source: payload?.['source'],
        count: payload?.['count'],
      });
      return;
    }
    if (event === 'load_settled') {
      otTimingEnd('paint_and_settle', 'paint_and_settle', {
        settleAttemptCount: payload?.['settleAttemptCount'],
      });
      otTimingEnd('load', 'load_total');
      const timingMs = payload?.['timingMs'];
      otTimingNote('load_settled', {
        sinceLoadMs,
        settleAttemptCount: payload?.['settleAttemptCount'],
        timingMs,
      });
      otTimingSummary(state.loadId);
      return;
    }
    if (event === 'pane_destroy') {
      otTimingNote('pane_destroy', {
        sinceLoadMs,
        paneId: payload?.['paneId'],
      });
    }
  },

  logPaneApply(
    paneId: string,
    path: 'incremental' | 'full' | 'skipped',
    extra?: Record<string, unknown>,
  ): void {
    this.log('live_pane_apply', { paneId, path, ...extra });
  },

  logPaneSetData(
    phase: 'before' | 'after',
    snapshot: ChartViewportSnapshot,
    extra?: Record<string, unknown>,
  ): void {
    this.log(`pane_setdata_${phase}`, { ...snapshot, ...extra });
  },

  endLoad(payload?: Record<string, unknown>): void {
    if (!state.enabled || !state.loadId) {
      return;
    }
    const verdict = analyzeLoadVerdict(state.events);
    this.log('load_complete', {
      ...payload,
      failed: verdict.failed,
      failureReason: verdict.failureReason,
      cause: verdict.cause,
    });
    if (verdict.failed) {
      otConsoleWrite({
        ns: 'ot:load',
        topic: 'FAIL',
        kv: {
          loadId: state.loadId,
          failureReason: verdict.failureReason,
          cause: verdict.cause,
          eventOrder: this.dumpObject().eventOrder,
        },
        level: 'warn',
      });
    } else if (state.verbose) {
      const source = payload?.['source'] ?? '?';
      const candleCount = payload?.['candleCount'] ?? '?';
      otLog(
        'load',
        `OK loadId=${state.loadId} source=${source} candles=${candleCount}`,
      );
    }
  },

  dumpObject(): ChartLoadDump {
    const verdict = analyzeLoadVerdict(state.events);
    return {
      loadId: state.loadId,
      eventOrder: state.events.map((e) => e.event),
      events: [...state.events],
      failed: verdict.failed,
      failureReason: verdict.failureReason,
      cause: verdict.cause,
    };
  },

  dump(): string {
    return JSON.stringify(this.dumpObject(), null, 2);
  },

  /** Live pane viewport snapshots for e2e (Pattern/price parity). */
  setPaneSnapProvider(provider: (() => ChartViewportSnapshot[]) | null): void {
    state.paneSnapProvider = provider;
  },

  snapPanes(): ChartViewportSnapshot[] {
    return state.paneSnapProvider?.() ?? [];
  },

  installWindowDump(): void {
    installOtNamespace({
      dump: () => this.dump(),
      snapPanes: () => this.snapPanes(),
      enable: () => this.configure({ enabled: true }),
      disable: () => this.configure({ enabled: false }),
      setVerbose: (verbose) => this.setVerbose(verbose),
    });
  },
};
