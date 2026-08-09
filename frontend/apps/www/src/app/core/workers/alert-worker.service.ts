// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import PromiseWorker from 'promise-worker';
import { ALERT_WEBWORKER_FACTORY } from './alert-worker.token';
import type { OhlcCandle } from '../chart/load/chart.service';
import type { CandleSoundAlert } from '../types/alert.types';
import {
  type AlertEvalRuntime,
  type EvaluateAlertsBatchResult,
} from '../alerts/alert-evaluate.util';
import { WASM_ASSET_PATH } from '../wasm/wasm.factory';

type InitWorkerResponse = {
  ready?: boolean;
  error?: string;
};

export interface EvaluateAlertsWorkerInput {
  candles: OhlcCandle[];
  alerts: CandleSoundAlert[];
  runtimeByAlertId: Record<string, AlertEvalRuntime>;
}

/** Hosts the alert evaluation web worker client. */
@Injectable({
  providedIn: 'root',
})
export class AlertWorkerService {
  private readonly factory = inject(ALERT_WEBWORKER_FACTORY);
  private readonly document = inject(DOCUMENT);
  private readonly wasmAssetPath = inject(WASM_ASSET_PATH, { optional: true });

  private worker: Worker | undefined;
  private promiseWorker: PromiseWorker | undefined;
  private initDone = false;

  /** Initializes the alert worker with the WASM module. */
  async init(wasmUrl: string): Promise<void> {
    this.activateWorker();
    const pw = this.promiseWorker;
    if (!pw) throw new Error('AlertWorkerService: worker not initialized');
    const res = (await pw.postMessage<InitWorkerResponse>({
      type: 'init',
      wasmUrl,
    })) as InitWorkerResponse;
    if (res?.error) {
      throw new Error(res.error);
    }
    this.initDone = true;
  }

  /** Evaluates candle-sound alerts in the dedicated worker (WASM required for Renko/HA). */
  async evaluateAlerts(
    input: EvaluateAlertsWorkerInput,
  ): Promise<EvaluateAlertsBatchResult> {
    if (!this.initDone) {
      await this.init(this.getDefaultWasmUrl());
    }
    this.activateWorker();
    const pw = this.promiseWorker;
    if (!pw) throw new Error('AlertWorkerService: worker not initialized');
    const res = (await pw.postMessage<
      EvaluateAlertsBatchResult | InitWorkerResponse
    >({
      type: 'evaluateAlerts',
      candles: input.candles,
      alerts: input.alerts,
      runtimeByAlertId: input.runtimeByAlertId,
    })) as EvaluateAlertsBatchResult | InitWorkerResponse;
    if ('error' in res && typeof res.error === 'string') {
      throw new Error(res.error);
    }
    if (!('fires' in res) || !('runtimeByAlertId' in res)) {
      throw new Error('AlertWorkerService: invalid evaluateAlerts response');
    }
    return res;
  }

  private getDefaultWasmUrl(): string {
    const path = this.wasmAssetPath ?? 'assets/open_trading_wasm_bg.wasm';
    const base = this.document.baseURI ?? this.document.location?.origin + '/';
    return new URL(path, base).href;
  }

  private activateWorker(): void {
    if (this.worker !== undefined) return;
    const [w, pw] = this.factory();
    this.worker = w;
    this.promiseWorker = pw;
  }
}
