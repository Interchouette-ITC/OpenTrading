// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_PREFIX } from '../constants/api.constants';
import type {
  TradingPlanPayload,
  PatternScreenshotPayload,
} from '../ai/conversation.service';

export interface TradingPlan {
  id: number;
  symbol: string;
  user_id: string;
  direction: string;
  entry: string;
  targets: string[];
  invalidation: string;
  timing: string;
  content: string;
  screenshot_json?: PatternScreenshotPayload | null;
  created_at: string;
}

export interface ListTradingPlansResponse {
  trading_plans: TradingPlan[];
}

/** HTTP client for trading-plan CRUD under `/trading-plans`. */
@Injectable({
  providedIn: 'root',
})
export class TradingPlanService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = API_PREFIX;

  /** Lists trading plans, optionally filtered by symbol. */
  list(symbol?: string): Observable<ListTradingPlansResponse> {
    const params = symbol ? `?symbol=${encodeURIComponent(symbol)}` : '';
    return this.http.get<ListTradingPlansResponse>(
      `${this.apiUrl}/trading-plans${params}`,
    );
  }

  /** Fetches one trading plan by id. */
  get(id: number): Observable<TradingPlan> {
    return this.http.get<TradingPlan>(`${this.apiUrl}/trading-plans/${id}`);
  }

  /** Deletes a trading plan by id. */
  delete(id: number): Observable<unknown> {
    return this.http.delete(`${this.apiUrl}/trading-plans/${id}`);
  }

  /** Creates a trading plan from payload and optional screenshot. */
  createFromPlan(
    symbol: string,
    plan: TradingPlanPayload,
    screenshot?: PatternScreenshotPayload,
  ): Observable<TradingPlan> {
    const body: Record<string, unknown> = { symbol, plan };
    if (screenshot) {
      body['screenshot'] = screenshot;
    }
    return this.http.post<TradingPlan>(`${this.apiUrl}/trading-plans`, body);
  }
}
