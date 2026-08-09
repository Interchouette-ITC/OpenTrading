// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { NgModule } from '@angular/core';
import {
  PATTERN_COMPOSITE_WORKER_FACTORY,
  type PatternCompositeWorkerFactory,
} from './pattern-composite-worker.token';
import { PatternCompositeWorkerService } from './pattern-composite-worker.service';

const patternCompositeWorkerProvider = {
  provide: PATTERN_COMPOSITE_WORKER_FACTORY,
  useValue: function (): Worker {
    return new Worker(new URL('./pattern-composite.worker', import.meta.url), {
      name: 'pattern-composite.worker',
      type: 'module',
    });
  } satisfies PatternCompositeWorkerFactory,
};

/** NgModule providers for the pattern composite worker. */
@NgModule({
  providers: [patternCompositeWorkerProvider, PatternCompositeWorkerService],
})
export class PatternCompositeWorkerModule {}
