// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_PREFIX } from '../constants/api.constants';
import type { PatternPayload } from '../ai/llm-chat.service';
import type { PatternScreenshotPayload } from '../ai/conversation.service';

export interface RecognizedPattern {
  id: number;
  symbol: string;
  user_id: string;
  pattern_name: string;
  bias: string;
  patterns_json: PatternPayload;
  screenshot_json?: PatternScreenshotPayload | null;
  content: string;
  created_at: string;
}

export interface ListRecognizedPatternsResponse {
  recognized_patterns: RecognizedPattern[];
}

/** HTTP client for recognized-pattern CRUD under `/recognized-patterns`. */
@Injectable({
  providedIn: 'root',
})
export class RecognizedPatternService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = API_PREFIX;

  /** Lists recognized patterns, optionally filtered by symbol. */
  list(symbol?: string): Observable<ListRecognizedPatternsResponse> {
    const params = symbol ? `?symbol=${encodeURIComponent(symbol)}` : '';
    return this.http.get<ListRecognizedPatternsResponse>(
      `${this.apiUrl}/recognized-patterns${params}`,
    );
  }

  /** Fetches one recognized pattern by id. */
  get(id: number): Observable<RecognizedPattern> {
    return this.http.get<RecognizedPattern>(
      `${this.apiUrl}/recognized-patterns/${id}`,
    );
  }

  /** Deletes a recognized pattern by id. */
  delete(id: number): Observable<unknown> {
    return this.http.delete(`${this.apiUrl}/recognized-patterns/${id}`);
  }

  /** Creates a recognized pattern from payload and optional screenshot. */
  createFromPattern(
    symbol: string,
    pattern: PatternPayload,
    screenshot?: PatternScreenshotPayload,
  ): Observable<RecognizedPattern> {
    const body: Record<string, unknown> = { symbol, pattern };
    if (screenshot) {
      body['screenshot'] = screenshot;
    }
    return this.http.post<RecognizedPattern>(
      `${this.apiUrl}/recognized-patterns`,
      body,
    );
  }
}
