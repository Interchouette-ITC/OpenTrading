// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { NgModule } from '@angular/core';
import { ALERT_WEBWORKER_FACTORY } from './alert-worker.token';
import PromiseWorker from 'promise-worker';
import { AlertWorkerService } from './alert-worker.service';

const alertWorkerProvider = {
  provide: ALERT_WEBWORKER_FACTORY,
  useValue: function (): [Worker, PromiseWorker] {
    const worker = new Worker(new URL('./alert.worker', import.meta.url), {
      name: 'alert.worker',
      type: 'module',
    });
    return [worker, new PromiseWorker(worker)];
  },
};

/** NgModule providers for the alert worker service. */
@NgModule({
  providers: [alertWorkerProvider, AlertWorkerService],
})
export class AlertWorkerModule {}
