// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject } from '@angular/core';
import PromiseWorker from 'promise-worker';
import { HIGHLIGHT_WEBWORKER_FACTORY } from './highlight-worker.token';
import type {
  HighlightCodeBlock,
  HighlightRequest,
  HighlightResponse,
} from './highlight-worker.types';

/** Hosts the chart highlight web worker client. */
@Injectable({
  providedIn: 'root',
})
export class HighlightWorkerService {
  private readonly factory = inject(HIGHLIGHT_WEBWORKER_FACTORY);

  private worker: Worker | undefined;
  private promiseWorker: PromiseWorker | undefined;

  /** Highlight blocks. */
  async highlightBlocks(blocks: HighlightCodeBlock[]): Promise<string[]> {
    if (blocks.length === 0) {
      return [];
    }
    this.activateWorker();
    const pw = this.promiseWorker;
    if (!pw) {
      throw new Error('HighlightWorkerService: worker not initialized');
    }
    const res = (await pw.postMessage<HighlightResponse, HighlightRequest>({
      blocks,
    })) as HighlightResponse;
    return res?.html ?? [];
  }

  private activateWorker(): void {
    if (this.worker !== undefined) {
      return;
    }
    const [w, pw] = this.factory();
    this.worker = w;
    this.promiseWorker = pw;
  }
}
