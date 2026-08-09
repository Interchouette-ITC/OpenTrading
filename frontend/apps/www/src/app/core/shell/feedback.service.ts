// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { TRADING_PREFIX } from '../constants/api.constants';

export type FeedbackCategory = 'idea' | 'bug' | 'urgent';

export interface FeedbackAttachmentPayload {
  filename: string;
  mime_type: string;
  data_base64: string;
}

export interface FeedbackSubmitPayload {
  category: FeedbackCategory;
  message: string;
  name?: string;
  email?: string;
  context?: string;
  route?: string;
  version?: string;
  attachments?: FeedbackAttachmentPayload[];
}

export interface FeedbackResponse {
  ok: boolean;
}

/** POST /feedback on the Rust API. */
@Injectable({
  providedIn: 'root',
})
export class FeedbackService {
  private readonly http = inject(HttpClient);

  /** Submits . */
  submit(payload: FeedbackSubmitPayload): Observable<FeedbackResponse> {
    return this.http.post<FeedbackResponse>(
      `${TRADING_PREFIX}/feedback`,
      payload,
    );
  }
}
