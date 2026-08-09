// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { from, type Observable } from 'rxjs';
import PromiseWorker from 'promise-worker';
import { PRICE_WEBWORKER_FACTORY } from './price-worker.token';
import type { ComputedPriceItem, RawPriceItem } from './price-worker.types';
import { WASM_ASSET_PATH } from '../wasm/wasm.factory';

type WorkerResponse =
  | { ready?: boolean; error?: string; items?: ComputedPriceItem[] }
  | undefined;

/** Hosts the price computation web worker client. */
@Injectable({
  providedIn: 'root',
})
export class PriceWorkerService {
  private readonly factory = inject(PRICE_WEBWORKER_FACTORY);
  private readonly document = inject(DOCUMENT);
  private readonly wasmAssetPath = inject(WASM_ASSET_PATH, { optional: true });

  private worker: Worker | undefined;
  private promiseWorker: PromiseWorker | undefined;
  private initDone = false;

  /**
   * Initialize the worker with the WASM module. Call once before compute24hFromRaw, or let compute24hFromRaw init on first use.
   */
  async init(wasmUrl: string): Promise<void> {
    this.activateWorker();
    const pw = this.promiseWorker;
    if (!pw) throw new Error('PriceWorkerService: worker not initialized');
    const res = (await pw.postMessage<WorkerResponse>({
      type: 'init',
      wasmUrl,
    })) as WorkerResponse;
    if (res?.error) {
      throw new Error(res.error);
    }
    this.initDone = true;
  }

  private getDefaultWasmUrl(): string {
    const path = this.wasmAssetPath ?? 'assets/open_trading_wasm_bg.wasm';
    const base = this.document.baseURI ?? this.document.location?.origin + '/';
    return new URL(path, base).href;
  }

  /**
   * Compute 24h change from raw price items. Inits worker with default WASM URL on first use if init() was not called.
   */
  async compute24hFromRaw(
    rawItems: RawPriceItem[],
  ): Promise<ComputedPriceItem[]> {
    if (!this.initDone) {
      await this.init(this.getDefaultWasmUrl());
    }
    this.activateWorker();
    const pw = this.promiseWorker;
    if (!pw) throw new Error('PriceWorkerService: worker not initialized');
    const res = (await pw.postMessage<WorkerResponse>({
      type: 'compute',
      items: rawItems,
    })) as WorkerResponse;
    if (res?.error) {
      throw new Error(res.error);
    }
    if (!res?.items) {
      throw new Error('PriceWorkerService: no items in response');
    }
    return res.items;
  }

  /**
   * Same as compute24hFromRaw but returns an Observable for use with RxJS pipelines.
   */
  compute24hFromRaw$(
    rawItems: RawPriceItem[],
  ): Observable<ComputedPriceItem[]> {
    return from(this.compute24hFromRaw(rawItems));
  }

  private activateWorker(): void {
    if (this.worker !== undefined) return;
    const [w, pw] = this.factory();
    this.worker = w;
    this.promiseWorker = pw;
  }
}
