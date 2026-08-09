// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/// <reference lib="webworker" />

/**
 * Alert worker: loads WASM once, then evaluates candle-sound alerts off the main thread.
 * Uses promise-worker protocol: one message in, one value (or promise) out.
 */

import registerPromiseWorker from 'promise-worker/register';
import type { OhlcCandle } from '../chart/load/chart.service';
import type { CandleSoundAlert } from '../types/alert.types';
import {
  evaluateAlertsBatch,
  type AlertEvalRuntime,
  type EvaluateAlertsBatchResult,
} from '../alerts/alert-evaluate.util';

type InitMessage = { type: 'init'; wasmUrl: string };
type EvaluateAlertsMessage = {
  type: 'evaluateAlerts';
  candles: OhlcCandle[];
  alerts: CandleSoundAlert[];
  runtimeByAlertId: Record<string, AlertEvalRuntime>;
};
type InMessage = InitMessage | EvaluateAlertsMessage;

let wasmReady = false;

registerPromiseWorker(async (message: InMessage): Promise<unknown> => {
  if (!message || typeof (message as { type?: string }).type !== 'string') {
    return { error: 'invalid message' };
  }

  if (message.type === 'init') {
    const wasmUrl = (message as InitMessage).wasmUrl;
    try {
      const wasm = await import('open-trading-wasm');
      await wasm.default({ module_or_path: wasmUrl });
      wasmReady = true;
      return { ready: true };
    } catch (err) {
      wasmReady = false;
      return {
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  if (message.type === 'evaluateAlerts') {
    const payload = message as EvaluateAlertsMessage;
    if (!Array.isArray(payload.candles) || !Array.isArray(payload.alerts)) {
      return { error: 'invalid evaluateAlerts payload' };
    }
    if (!wasmReady) {
      return { error: 'WASM not initialized' };
    }
    const result: EvaluateAlertsBatchResult = evaluateAlertsBatch({
      candles: payload.candles,
      alerts: payload.alerts,
      runtimeByAlertId: payload.runtimeByAlertId ?? {},
    });
    return result;
  }

  return { error: 'unknown message type' };
});
