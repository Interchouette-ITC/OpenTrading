// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable } from '@angular/core';
import type { ChartViewportSnapshot } from './chart-load-diagnostics-snapshot';
import {
  chartLoadDiagnostics,
  type ChartLoadDump,
} from './chart-load-diagnostics';

/** Angular wrapper around chart load debug logging (`environment.chartLoadDebug`). */
@Injectable({ providedIn: 'root' })
export class ChartLoadDiagnosticsService {
  /** Returns whether chart load debug logging is active. */
  isEnabled(): boolean {
    return chartLoadDiagnostics.isEnabled();
  }

  /** Returns milliseconds elapsed since the current load began. */
  elapsedMs(): number {
    return chartLoadDiagnostics.elapsedMs();
  }

  /** Starts a diagnostic load session and returns its load id. */
  beginLoad(params: {
    symbol: string;
    exchangeId: number;
    interval: string;
    loadKey?: string;
    effectGeneration?: number;
    supersededLoadId?: string;
  }): string {
    return chartLoadDiagnostics.beginLoad({
      symbol: params.symbol,
      exchangeId: params.exchangeId,
      interval: params.interval,
      loadKey:
        params.loadKey ??
        `${params.symbol}:${params.exchangeId}:${params.interval}`,
      effectGeneration: params.effectGeneration ?? 0,
      supersededLoadId: params.supersededLoadId,
    });
  }

  /** Appends a named event with optional payload to the load dump. */
  log(event: string, payload?: Record<string, unknown>): void {
    chartLoadDiagnostics.log(event, payload);
  }

  /** Logs before/after viewport snapshots around pane setData. */
  logPaneSetData(
    phase: 'before' | 'after',
    snapshot: ChartViewportSnapshot,
    extra?: Record<string, unknown>,
  ): void {
    chartLoadDiagnostics.logPaneSetData(phase, snapshot, extra);
  }

  /** Finalizes the current diagnostic load session. */
  endLoad(payload?: Record<string, unknown>): void {
    chartLoadDiagnostics.endLoad(payload);
  }

  /** Returns the load dump as a JSON string. */
  dump(): string {
    return chartLoadDiagnostics.dump();
  }

  /** Returns the structured load dump object. */
  dumpObject(): ChartLoadDump {
    return chartLoadDiagnostics.dumpObject();
  }

  /** Registers a callback that supplies pane alignment snapshots. */
  setPaneSnapProvider(provider: (() => ChartViewportSnapshot[]) | null): void {
    chartLoadDiagnostics.setPaneSnapProvider(provider);
  }

  /** Logs pane data apply path (`incremental`, `full`, or `skipped`). */
  logPaneApply(
    paneId: string,
    path: 'incremental' | 'full' | 'skipped',
    extra?: Record<string, unknown>,
  ): void {
    chartLoadDiagnostics.logPaneApply(paneId, path, extra);
  }
}
