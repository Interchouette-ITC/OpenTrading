// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { NgModule } from '@angular/core';
import { PRICE_WEBWORKER_FACTORY } from './price-worker.token';
import PromiseWorker from 'promise-worker';
import { PriceWorkerService } from './price-worker.service';

const priceWorkerProvider = {
  provide: PRICE_WEBWORKER_FACTORY,
  useValue: function (): [Worker, PromiseWorker] {
    const worker = new Worker(new URL('./price.worker', import.meta.url), {
      name: 'price.worker',
      type: 'module',
    });
    return [worker, new PromiseWorker(worker)];
  },
};

/** NgModule providers for the price worker service. */
@NgModule({
  providers: [priceWorkerProvider, PriceWorkerService],
})
export class PriceWorkerModule {}
