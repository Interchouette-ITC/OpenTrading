// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { AlertEvalTrace } from './alert-diagnostics';
import type { OhlcCandle } from '../chart/load/chart.service';
import type {
  AlertFiringPayload,
  CandleSoundAlert,
} from '../types/alert.types';
import {
  detectAlertSnapshotChange,
  evaluationCandlesForSource,
} from './alert-candle-source.util';
import { resolveCandleAlertFire } from './candle-alert-fire.util';
import {
  createExchangeBarCloseState,
  type ExchangeBarCloseState,
} from '../chart/price/candle-close.util';
import { evaluateIndicatorFiltersOnBar } from './alert-indicator-filter-eval.util';

export interface AlertEvalRuntime {
  previousCandles: OhlcCandle[];
  previousRenkoBrickCount: number;
  /** Exchange open_time of the last bar that produced a fire (dedupe key). */
  // TODO: add optional cooldownMs gate when time throttling beyond bar dedupe is needed.
  lastFiredBarOpenTime: number | null;
  exchangeBarCloseState: ExchangeBarCloseState;
}

/** Creates alert eval runtime. */
export function createAlertEvalRuntime(): AlertEvalRuntime {
  return {
    previousCandles: [],
    previousRenkoBrickCount: 0,
    lastFiredBarOpenTime: null,
    exchangeBarCloseState: createExchangeBarCloseState(),
  };
}

export interface AlertEvalFireResult {
  alertId: string;
  soundId: string;
  summary: string;
  payload: AlertFiringPayload;
  volume: number;
}

function formingOpenTime(candles: OhlcCandle[]): number | null {
  const last = candles[candles.length - 1];
  return last?.open_time ?? null;
}

function buildEvalTrace(
  alert: CandleSoundAlert,
  changeKind: string,
  candles: OhlcCandle[],
  change: {
    kind: string;
    direction?: string;
    closedBar?: OhlcCandle;
  },
  skipReason: string | null,
  fired: boolean,
): AlertEvalTrace {
  return {
    alertId: alert.id,
    symbol: alert.symbol,
    interval: alert.interval,
    changeKind,
    formingOpenTime: formingOpenTime(candles),
    closedBarOpenTime: change.closedBar?.open_time ?? null,
    direction: change.direction ?? null,
    skipReason,
    fired,
  };
}

/** Evaluates one alert against a fresh OHLC snapshot; returns fire decision if any. */
export function evaluateAlertOnSnapshot(
  alert: CandleSoundAlert,
  candles: OhlcCandle[],
  runtime: AlertEvalRuntime,
): {
  fire: AlertEvalFireResult | null;
  runtime: AlertEvalRuntime;
  trace: AlertEvalTrace;
} {
  const { change, nextRenkoBrickCount, exchangeBarState } =
    detectAlertSnapshotChange(
      runtime.previousCandles,
      candles,
      alert.candleSource,
      runtime.previousRenkoBrickCount,
      runtime.exchangeBarCloseState,
    );

  const nextRuntime: AlertEvalRuntime = {
    previousCandles: candles,
    previousRenkoBrickCount: nextRenkoBrickCount,
    lastFiredBarOpenTime: runtime.lastFiredBarOpenTime,
    exchangeBarCloseState: exchangeBarState,
  };

  if (change.kind !== 'bar_closed' || !change.direction) {
    return {
      fire: null,
      runtime: nextRuntime,
      trace: buildEvalTrace(alert, change.kind, candles, change, null, false),
    };
  }

  const closedBar = change.closedBar;
  if (!closedBar) {
    return {
      fire: null,
      runtime: nextRuntime,
      trace: buildEvalTrace(
        alert,
        change.kind,
        candles,
        change,
        'missing_closed_bar',
        false,
      ),
    };
  }

  if (runtime.lastFiredBarOpenTime === closedBar.open_time) {
    return {
      fire: null,
      runtime: nextRuntime,
      trace: buildEvalTrace(
        alert,
        change.kind,
        candles,
        change,
        'dedupe_bar',
        false,
      ),
    };
  }

  const barIndex = change.closedBarIndex ?? Math.max(0, candles.length - 2);
  const evaluationCandles = evaluationCandlesForSource(
    candles,
    alert.candleSource,
  );
  const filters = alert.filters ?? [];
  const filtersPassed =
    filters.length === 0
      ? true
      : evaluateIndicatorFiltersOnBar(evaluationCandles, filters, barIndex)
          .passed;

  if (filters.length > 0 && !filtersPassed) {
    return {
      fire: null,
      runtime: nextRuntime,
      trace: buildEvalTrace(
        alert,
        change.kind,
        candles,
        change,
        'filters_failed',
        false,
      ),
    };
  }

  const decision = resolveCandleAlertFire({
    alert,
    change,
    candles,
    evaluationCandles,
    barIndex,
    filtersPassed,
    formingBarOpenTime: formingOpenTime(candles),
  });
  if (!decision) {
    return {
      fire: null,
      runtime: nextRuntime,
      trace: buildEvalTrace(
        alert,
        change.kind,
        candles,
        change,
        'no_sound',
        false,
      ),
    };
  }

  nextRuntime.lastFiredBarOpenTime = closedBar.open_time;

  return {
    fire: {
      alertId: alert.id,
      soundId: decision.soundId,
      summary: decision.summary,
      payload: decision.payload,
      volume: decision.volume,
    },
    runtime: nextRuntime,
    trace: buildEvalTrace(alert, change.kind, candles, change, null, true),
  };
}

export interface EvaluateAlertsBatchInput {
  candles: OhlcCandle[];
  alerts: CandleSoundAlert[];
  runtimeByAlertId: Record<string, AlertEvalRuntime>;
}

export interface EvaluateAlertsBatchResult {
  fires: AlertEvalFireResult[];
  runtimeByAlertId: Record<string, AlertEvalRuntime>;
  traces: AlertEvalTrace[];
}

/** Evaluates multiple alerts sharing the same OHLC snapshot. */
export function evaluateAlertsBatch(
  input: EvaluateAlertsBatchInput,
): EvaluateAlertsBatchResult {
  const runtimeByAlertId = { ...input.runtimeByAlertId };
  const fires: AlertEvalFireResult[] = [];
  const traces: AlertEvalTrace[] = [];

  for (const alert of input.alerts) {
    const runtime = runtimeByAlertId[alert.id] ?? createAlertEvalRuntime();
    const result = evaluateAlertOnSnapshot(alert, input.candles, runtime);
    runtimeByAlertId[alert.id] = result.runtime;
    traces.push(result.trace);
    if (result.fire) {
      fires.push(result.fire);
    }
  }

  return { fires, runtimeByAlertId, traces };
}
