// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable } from '@angular/core';
import { ModalOpenCloseService } from './modal-open-close.service';

/** Modal open/close state for precompute config. */
@Injectable({
  providedIn: 'root',
})
export class PrecomputeConfigModalService extends ModalOpenCloseService {}
