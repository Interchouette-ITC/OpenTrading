// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { InjectionToken } from '@angular/core';

export type PatternCompositeWorkerFactory = () => Worker;

export const PATTERN_COMPOSITE_WORKER_FACTORY =
  new InjectionToken<PatternCompositeWorkerFactory>(
    'PATTERN_COMPOSITE_WORKER_FACTORY',
  );
