// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map, tap } from 'rxjs/operators';
import { TRADING_PREFIX } from '../constants/api.constants';
import {
  isVisionModel,
  type LlmModelOption,
} from '../constants/llm-models.constants';
import type { LlmProviderId } from '../constants/llm-providers.constants';
import {
  LlmCredentialsService,
  type LlmRequestCredentials,
} from './llm-credentials.service';
import { LocalStorageService } from '../shell/local-storage.service';
import { llmModelsCacheStorageKey } from '../constants/storage-keys';

interface CloudModelsResponse {
  models: LlmModelOption[];
  source: string;
  error?: string;
}

export interface LlmModelsRefreshResult {
  models: LlmModelOption[];
  source: 'api' | 'error';
  error?: string;
}

/**
 * Fetches provider model lists from the Rust API and caches successful responses.
 */
@Injectable({
  providedIn: 'root',
})
export class LlmModelsService {
  private readonly http = inject(HttpClient);
  private readonly credentials = inject(LlmCredentialsService);
  private readonly storage = inject(LocalStorageService);

  /** Returns cached model options for the provider, or an empty array. */
  getCachedModels(provider: LlmProviderId): LlmModelOption[] {
    return this.loadCache(provider) ?? [];
  }

  /** Removes the cached model list for the provider from localStorage. */
  clearCache(provider: LlmProviderId): void {
    this.storage.remove(this.cacheKey(provider));
  }

  /** Returns all cached chat models for the provider. */
  getChatModels(provider: LlmProviderId): LlmModelOption[] {
    return this.getCachedModels(provider);
  }

  /** Returns cached models with vision capability for the provider. */
  getVisionModels(provider: LlmProviderId): LlmModelOption[] {
    return this.getCachedModels(provider).filter((m) => isVisionModel(m));
  }

  /** Fetches models from the API and updates or clears the provider cache. */
  refreshModelsWithSource(
    provider: LlmProviderId,
  ): Observable<LlmModelsRefreshResult> {
    const creds = this.credentials.getRequestCredentials();
    const path = `${TRADING_PREFIX}/llm/${provider}/models`;
    const body = { credentials: creds };
    return this.http.post<CloudModelsResponse>(path, body).pipe(
      map((res) => this.mapRefreshResponse(provider, res)),
      tap((res) => {
        if (res.source === 'api' && res.models.length > 0) {
          this.saveCache(provider, res.models);
        } else if (res.source === 'error') {
          this.clearCache(provider);
        }
      }),
      catchError((err) => {
        this.clearCache(provider);
        const message = this.httpErrorMessage(err);
        return of({
          source: 'error' as const,
          models: [],
          error: message,
        });
      }),
    );
  }

  /** Refreshes models from the API and emits the model list only. */
  refreshModels(provider: LlmProviderId): Observable<LlmModelOption[]> {
    return this.refreshModelsWithSource(provider).pipe(
      map((res) => res.models),
    );
  }

  /** Returns models with duplicate ids removed, preserving first occurrence order. */
  dedupeModels(models: LlmModelOption[]): LlmModelOption[] {
    const seen = new Set<string>();
    const out: LlmModelOption[] = [];
    for (const m of models) {
      if (!seen.has(m.id)) {
        seen.add(m.id);
        out.push(m);
      }
    }
    return out;
  }

  private mapRefreshResponse(
    provider: LlmProviderId,
    res: CloudModelsResponse,
  ): LlmModelsRefreshResult {
    if (res.source === 'error' || res.error) {
      const error = res.error ?? 'Provider model list is unavailable.';
      return { source: 'error', models: [], error };
    }
    const models = this.dedupeModels(
      res.models.map((m) => this.normalizeModelOption(m)),
    );
    return { source: 'api', models };
  }

  private httpErrorMessage(err: unknown): string {
    if (err instanceof Error && err.message.trim().length > 0) {
      return err.message;
    }
    return 'Could not reach the backend model list endpoint.';
  }

  private cacheKey(provider: LlmProviderId): string {
    return llmModelsCacheStorageKey(provider);
  }

  private normalizeModelOption(raw: LlmModelOption): LlmModelOption {
    const extended = raw as LlmModelOption & {
      max_input_tokens?: number;
      max_output_tokens?: number;
      rate_limit_tier?: string;
      quota_summary?: string;
    };
    return {
      id: extended.id,
      label: extended.label,
      capabilities: extended.capabilities,
      recommended: extended.recommended,
      billing: extended.billing,
      maxInputTokens: extended.maxInputTokens ?? extended.max_input_tokens,
      maxOutputTokens: extended.maxOutputTokens ?? extended.max_output_tokens,
      rateLimitTier: extended.rateLimitTier ?? extended.rate_limit_tier,
      quotaSummary: extended.quotaSummary ?? extended.quota_summary,
    };
  }

  private loadCache(provider: LlmProviderId): LlmModelOption[] | null {
    const raw = this.storage.get<LlmModelOption[] | null>(
      this.cacheKey(provider),
      null,
    );
    if (Array.isArray(raw) && raw.length > 0) {
      return raw.map((m) => this.normalizeModelOption(m));
    }
    return null;
  }

  private saveCache(provider: LlmProviderId, models: LlmModelOption[]): void {
    this.storage.set(this.cacheKey(provider), models);
  }
}

export type { LlmRequestCredentials };
