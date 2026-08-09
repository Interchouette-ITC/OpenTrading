// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { EMPTY } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { TRADING_PREFIX } from '../constants/api.constants';
import { isHostedWeb } from '../shell/deployment-context.util';
import type { LlmProviderId } from '../constants/llm-providers.constants';

export interface HostedTurnContext {
  symbol?: string;
  exchange_id?: number;
  exchange?: string;
  market_type?: string;
  timeframe?: string;
  user_sentiment?: 'neutral' | 'bullish' | 'bearish';
  image_count?: number;
  request_plan?: boolean;
  request_pattern_reco?: boolean;
  request_pattern_illustration?: boolean;
}

export interface HostedTurnPayload {
  message: string;
  conversation_id?: number;
  provider?: LlmProviderId;
  model: string;
  context?: HostedTurnContext;
}

interface HostedTurnResponse {
  ok: boolean;
}

/** Posts hosted-turn payloads to the trading API when running as hosted web. */
@Injectable({
  providedIn: 'root',
})
export class HostedTurnSyncService {
  private readonly http = inject(HttpClient);

  /** Sync turn. */
  syncTurn(payload: HostedTurnPayload): void {
    if (!isHostedWeb()) {
      return;
    }
    this.http
      .post<HostedTurnResponse>(`${TRADING_PREFIX}/hosted/turns`, payload)
      .pipe(catchError(() => EMPTY))
      .subscribe();
  }
}
