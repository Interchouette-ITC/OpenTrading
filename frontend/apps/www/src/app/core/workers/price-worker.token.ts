// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { InjectionToken } from '@angular/core';
import type PromiseWorker from 'promise-worker';

export const PRICE_WEBWORKER_FACTORY = new InjectionToken<
  () => [Worker, PromiseWorker]
>('price-webworker-factory');
