// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { alertFeedKeyFromChartLoadKey } from './alert-feed-correlation.util';
import { apiIntervalDurationMs } from './alert-bar-time.util';
import { disableOtNamespaces, enableOtNamespaces, otDebug } from '../logging';

export interface AlertDiagnosticEvent {
  t: number;
  event: string;
  payload?: Record<string, unknown>;
}

export interface AlertEvalTrace {
  alertId: string;
  symbol: string;
  interval: string;
  changeKind: string;
  formingOpenTime: number | null;
  closedBarOpenTime: number | null;
  direction: string | null;
  skipReason: string | null;
  fired: boolean;
  feedKey?: string;
}

export interface AlertDiagnosticsLiveStatus {
  feedKey: string | null;
  feedConnected: boolean;
  feedFormingOpenTime: number | null;
  feedSnapshotAgeMs: number | null;
  chartLoadKey: string | null;
  chartFormingOpenTime: number | null;
  chartFeedKey: string | null;
  formingTimesMatch: boolean | null;
  lastTrace: AlertEvalTrace | null;
  lastTraceAtMs: number | null;
}

export interface AlertDiagnosticsDump {
  events: AlertDiagnosticEvent[];
  evalTraces: AlertEvalTrace[];
  live: AlertDiagnosticsLiveStatus;
}

interface AlertDiagnosticsState {
  enabled: boolean;
  startedAt: number;
  events: AlertDiagnosticEvent[];
  evalTraces: AlertEvalTrace[];
  feedKey: string | null;
  feedConnected: boolean;
  feedFormingOpenTime: number | null;
  feedSnapshotAtMs: number | null;
  chartLoadKey: string | null;
  chartFormingOpenTime: number | null;
  lastTrace: AlertEvalTrace | null;
  lastTraceAtMs: number | null;
}

type LiveStatusListener = (status: AlertDiagnosticsLiveStatus) => void;

const MAX_EVENTS = 500;
const MAX_TRACES = 200;

const state: AlertDiagnosticsState = {
  enabled: false,
  startedAt: 0,
  events: [],
  evalTraces: [],
  feedKey: null,
  feedConnected: false,
  feedFormingOpenTime: null,
  feedSnapshotAtMs: null,
  chartLoadKey: null,
  chartFormingOpenTime: null,
  lastTrace: null,
  lastTraceAtMs: null,
};

let liveStatusListener: LiveStatusListener | null = null;

function buildLiveStatus(): AlertDiagnosticsLiveStatus {
  const chartFeedKey = state.chartLoadKey
    ? alertFeedKeyFromChartLoadKey(state.chartLoadKey)
    : null;
  const formingTimesMatch =
    state.feedFormingOpenTime != null && state.chartFormingOpenTime != null
      ? state.feedFormingOpenTime === state.chartFormingOpenTime
      : null;
  return {
    feedKey: state.feedKey,
    feedConnected: state.feedConnected,
    feedFormingOpenTime: state.feedFormingOpenTime,
    feedSnapshotAgeMs:
      state.feedSnapshotAtMs != null
        ? Math.max(0, Date.now() - state.feedSnapshotAtMs)
        : null,
    chartLoadKey: state.chartLoadKey,
    chartFormingOpenTime: state.chartFormingOpenTime,
    chartFeedKey,
    formingTimesMatch,
    lastTrace: state.lastTrace,
    lastTraceAtMs: state.lastTraceAtMs,
  };
}

function emitLiveStatus(): void {
  liveStatusListener?.(buildLiveStatus());
}

function traceLatencyMs(trace: AlertEvalTrace): number | null {
  if (!trace.fired || trace.closedBarOpenTime == null || !trace.interval) {
    return null;
  }
  const durationMs = apiIntervalDurationMs(trace.interval);
  if (durationMs == null) {
    return null;
  }
  return Date.now() - (trace.closedBarOpenTime + durationMs);
}

/** Plain module for alert eval debug logging (`environment.alertDebug`). */
export const alertDiagnostics = {
  configure(options: { enabled: boolean }): void {
    state.enabled = options.enabled;
    if (options.enabled) {
      state.startedAt = performance.now();
      state.events = [];
      state.evalTraces = [];
      enableOtNamespaces('ot:alert', 'ot:alert:audio');
      this.installWindowDump();
    } else {
      disableOtNamespaces('ot:alert', 'ot:alert:audio');
    }
    emitLiveStatus();
  },

  isEnabled(): boolean {
    return state.enabled;
  },

  subscribeLiveStatus(listener: LiveStatusListener): () => void {
    liveStatusListener = listener;
    listener(buildLiveStatus());
    return () => {
      if (liveStatusListener === listener) {
        liveStatusListener = null;
      }
    };
  },

  getLiveStatus(): AlertDiagnosticsLiveStatus {
    return buildLiveStatus();
  },

  updateFeedStatus(params: {
    feedKey: string;
    connected: boolean;
    formingOpenTime: number | null;
  }): void {
    state.feedKey = params.feedKey;
    state.feedConnected = params.connected;
    state.feedFormingOpenTime = params.formingOpenTime;
    state.feedSnapshotAtMs = Date.now();
    emitLiveStatus();
    if (state.enabled) {
      this.log('feed_status', {
        feedKey: params.feedKey,
        connected: params.connected,
        formingOpenTime: params.formingOpenTime,
      });
    }
  },

  updateChartStatus(params: {
    loadKey: string;
    formingOpenTime: number | null;
  }): void {
    state.chartLoadKey = params.loadKey;
    state.chartFormingOpenTime = params.formingOpenTime;
    emitLiveStatus();
    if (state.enabled) {
      const live = buildLiveStatus();
      this.log('chart_status', {
        loadKey: params.loadKey,
        formingOpenTime: params.formingOpenTime,
        chartFeedKey: live.chartFeedKey,
        formingTimesMatch: live.formingTimesMatch,
      });
    }
  },

  log(event: string, payload?: Record<string, unknown>): void {
    if (!state.enabled) {
      return;
    }
    const entry: AlertDiagnosticEvent = {
      t: Math.round(performance.now() - state.startedAt),
      event,
      payload,
    };
    state.events.push(entry);
    if (state.events.length > MAX_EVENTS) {
      state.events.splice(0, state.events.length - MAX_EVENTS);
    }
    otDebug('ot:alert', event, entry);
  },

  recordAudioOutcome(params: {
    alertId: string;
    symbol: string;
    soundId: string;
    played: boolean;
    skipReason: string | null;
  }): void {
    if (state.enabled) {
      this.log('audio_outcome', params);
    }
  },

  recordEvalTraces(traces: readonly AlertEvalTrace[]): void {
    if (traces.length === 0) {
      return;
    }
    const fired = traces.filter((trace) => trace.fired);
    const primary = fired[0] ?? traces[traces.length - 1];
    if (primary) {
      state.lastTrace = primary;
      state.lastTraceAtMs = Date.now();
      emitLiveStatus();
    }
    if (!state.enabled) {
      return;
    }
    for (const trace of traces) {
      state.evalTraces.push(trace);
      if (state.evalTraces.length > MAX_TRACES) {
        state.evalTraces.splice(0, state.evalTraces.length - MAX_TRACES);
      }
      const latencyMs = traceLatencyMs(trace);
      otDebug('ot:alert', 'trace', {
        ...trace,
        latencyMs,
      });
    }
  },

  dumpObject(): AlertDiagnosticsDump {
    return {
      events: [...state.events],
      evalTraces: [...state.evalTraces],
      live: buildLiveStatus(),
    };
  },

  dump(): string {
    return JSON.stringify(this.dumpObject(), null, 2);
  },

  installWindowDump(): void {
    if (typeof window === 'undefined') {
      return;
    }
    const w = window as unknown as {
      __otAlertDump?: () => string;
    };
    w.__otAlertDump = () => this.dump();
  },
};
