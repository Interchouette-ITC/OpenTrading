// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable } from '@angular/core';
import { ModalOpenCloseService } from '../shell/modal-open-close.service';

/** Modal open/close state for the LLM settings dialog. */
@Injectable({
  providedIn: 'root',
})
export class LlmSettingsModalService extends ModalOpenCloseService {}
