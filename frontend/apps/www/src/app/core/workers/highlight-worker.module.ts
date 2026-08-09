// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { NgModule } from '@angular/core';
import PromiseWorker from 'promise-worker';
import { HIGHLIGHT_WEBWORKER_FACTORY } from './highlight-worker.token';
import { HighlightWorkerService } from './highlight-worker.service';

const highlightWorkerProvider = {
  provide: HIGHLIGHT_WEBWORKER_FACTORY,
  useValue: function (): [Worker, PromiseWorker] {
    const worker = new Worker(new URL('./highlight.worker', import.meta.url), {
      name: 'highlight.worker',
      type: 'module',
    });
    return [worker, new PromiseWorker(worker)];
  },
};

/** NgModule providers for the highlight worker service. */
@NgModule({
  providers: [highlightWorkerProvider, HighlightWorkerService],
})
export class HighlightWorkerModule {}
