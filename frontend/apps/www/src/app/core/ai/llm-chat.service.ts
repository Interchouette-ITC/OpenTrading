// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Observable, defer, from, switchMap } from 'rxjs';
import {
  LLM_CHAT_STREAM_PATH,
  resolveStreamWebSocketUrl,
  TRADING_PREFIX,
} from '../constants/api.constants';
import { SessionService } from '../shell/session.service';
import type { ChartViewport } from '../types/chart-viewport.types';
import type { PrecomputeConfig } from '../types/precompute-config.types';
import type { TradingPlanPayload } from './conversation.service';
import type { LlmRequestCredentials } from './llm-credentials.service';
import type { LlmProviderId } from '../constants/llm-providers.constants';
import type { LlmModelOption } from '../constants/llm-models.constants';

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LlmChatContext {
  symbol?: string;
  /** Current exchange in UI (1, 2, 3); default for market tools. */
  exchange_id?: number;
  /** Exchange display name (e.g. Binance); send with exchange_id so backend does not need to resolve. */
  exchange?: string;
  /** Instrument market type from chart selection (spot or perpetual). */
  market_type?: string;
  screenshot_images?: string[];
  /** Number of images sent; backend can reconcile with `screenshot_images.len()`. */
  image_count?: number;
  /** Per-image metadata: index, label, origin (in view | from data), and context (timeframe, symbol, exchange_id). Backend uses for vision labels and strict order. */
  screenshot_image_entries?: {
    index: number;
    label: string;
    origin: 'in view' | 'from data';
    timeframe?: string;
    symbol?: string;
    exchange_id?: number;
    chart_type?: string;
  }[];
  /** When true, backend instructs the model to respond with a trading plan; reply is marked hasPlan. */
  request_plan?: boolean;
  /** When true, backend runs pattern-recognition flow for patternReco chart screenshots. */
  request_pattern_reco?: boolean;
  /** When true, backend runs AI image-edit goal3 card after pattern recognition. */
  request_pattern_illustration?: boolean;
  /** Current chart timeframe (e.g. "1D", "60"); plan should target this in priority. */
  timeframe?: string;
  /** User-indicated sentiment hint for the model; plan may follow or override. */
  user_sentiment?: 'neutral' | 'bullish' | 'bearish';
  /** Finance LLM provider; backend falls back to chat provider when unset. */
  finance_provider?: LlmProviderId;
  /** Model to use for the finance engine (Fin Model); backend uses per finance provider default if unset. */
  finance_model?: string;
  /** Vision LLM provider; backend falls back to chat provider when unset. */
  vision_provider?: LlmProviderId;
  /** Model to use for vision when screenshots are attached; backend uses per vision provider default if unset. */
  vision_model?: string;
  /** Model for pattern chart illustration (image edit) when request_pattern_illustration is true. */
  illustration_model?: string;
  /** Intervals and blocks to include in precomputed JSON sent to the LLM; backend filters build_precomputed_market_json by this. */
  precompute_config?: PrecomputeConfig;
  /** Visible chart viewport when pattern reco screenshots are captured. */
  chart_viewport?: ChartViewport;
}

export type { ChartViewport };

export interface LlmChatRequest {
  /** When using conversation mode, backend loads history from DB; omit or leave empty when conversation_id + message are set. */
  messages?: LlmMessage[];
  context?: LlmChatContext;
  provider?: LlmProviderId;
  /** Chat model name (e.g. Ollama model name). */
  model: string;
  /** When set with message, backend uses DB-backed conversation history and persists the new turn. */
  conversation_id?: number;
  /** User id for conversation scope; backend defaults to "default" if omitted. */
  user_id?: string;
  /** New user message when using conversation mode (only this turn is sent; history from DB). */
  message?: string;
  /** Optional BYOK credentials from client Settings (not persisted server-side). */
  credentials?: LlmRequestCredentials;
}

export interface ProviderStatusEntry {
  id: string;
  available: boolean;
  source: 'request' | 'env' | 'default' | 'none';
  hint?: string;
}

export interface IllustrationServiceStatus {
  available: boolean;
  model?: string;
  label?: string;
  backend?: string;
}

export interface ProvidersResponse {
  providers: ProviderStatusEntry[];
  illustration?: IllustrationServiceStatus;
}

export interface ProviderTestResponse {
  ok: boolean;
  error?: string;
}

export interface CloudModelsResponse {
  models: LlmModelOption[];
  source: string;
}

interface StreamFrameChunk {
  type: 'chunk';
  content: string;
}

interface StreamFrameDone {
  type: 'done';
}

interface StreamFrameError {
  type: 'error';
  error: string;
}

interface StreamFrameStatus {
  type: 'status';
  phase: string;
  model: string;
  provider?: string;
  input_tokens?: number;
  usage_input_tokens?: number;
}

interface StreamFramePlan {
  type: 'plan';
  plan: TradingPlanPayload;
}

export interface PatternLevel {
  label: string;
  price: number;
}

export interface PatternLine {
  label: string;
  fromTime?: number;
  fromPrice?: number;
  toTime?: number;
  toPrice?: number;
}

export interface DetectedPattern {
  id: string;
  name: string;
  bias: 'bullish' | 'bearish' | 'neutral' | string;
  confidence?: number;
  breakout_direction?: 'up' | 'down' | 'unknown' | string;
  start_time?: number;
  end_time?: number;
  levels?: PatternLevel[];
  targets?: number[];
  invalidation?: number;
  lines?: PatternLine[];
  comment?: string;
}

export interface PatternPayload {
  patterns: DetectedPattern[];
  chart_viewport?: ChartViewport;
}

interface StreamFramePattern {
  type: 'pattern';
  payload: PatternDetectionResult;
  chart_viewport?: ChartViewport;
}

interface PatternDetectionResult {
  patterns: DetectedPattern[];
}

export interface PatternIllustrationPayload {
  dataUrl: string;
  label: string;
  mimeType: 'image/png';
}

interface StreamFramePatternIllustration {
  type: 'pattern_illustration';
  dataUrl: string;
  label: string;
}

type StreamFrame =
  | StreamFrameChunk
  | StreamFrameDone
  | StreamFrameError
  | StreamFrameStatus
  | StreamFramePlan
  | StreamFramePattern
  | StreamFramePatternIllustration;

/** Emitted when backend sends a structured plan (when request_plan was true). */
export interface LlmStreamPlan {
  plan: TradingPlanPayload;
}

/** Emitted for status updates: which LLM phase, provider, and model is currently running. */
export interface LlmStreamStatus {
  phase: string;
  model: string;
  provider?: string;
  inputTokens?: number;
  usageInputTokens?: number;
}

/** HTTP client for LLM chat, providers, Ollama models, and streaming turns. */
@Injectable({
  providedIn: 'root',
})
export class LlmChatService {
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);
  private readonly session = inject(SessionService);

  /** Fetches list of Ollama model names from the Rust backend. */
  getOllamaModels(): Observable<{ models: string[] }> {
    return this.http.get<{ models: string[] }>(
      `${TRADING_PREFIX}/llm/ollama/models`,
    );
  }

  /** Provider availability from backend (env); merge with client keys in UI. */
  getProviders(): Observable<ProvidersResponse> {
    return this.http.get<ProvidersResponse>(`${TRADING_PREFIX}/llm/providers`);
  }

  /** Provider availability including client credentials. */
  getProvidersWithCredentials(
    credentials: LlmRequestCredentials,
  ): Observable<ProvidersResponse> {
    return this.http.post<ProvidersResponse>(
      `${TRADING_PREFIX}/llm/providers/status`,
      { credentials },
    );
  }

  /** Test provider. */
  testProvider(
    provider: LlmProviderId,
    credentials: LlmRequestCredentials,
  ): Observable<ProviderTestResponse> {
    return this.http.post<ProviderTestResponse>(
      `${TRADING_PREFIX}/llm/providers/test`,
      { provider, credentials },
    );
  }

  /** Returns provider models. */
  getProviderModels(
    provider: LlmProviderId,
    credentials: LlmRequestCredentials,
  ): Observable<CloudModelsResponse> {
    return this.http.post<CloudModelsResponse>(
      `${TRADING_PREFIX}/llm/${provider}/models`,
      { credentials },
    );
  }

  /** Server-wide pattern illustration (NVIDIA / OpenAI env); independent of chat provider. */
  getIllustrationStatus(): Observable<IllustrationServiceStatus> {
    return this.http.get<IllustrationServiceStatus>(
      `${TRADING_PREFIX}/llm/illustration/status`,
    );
  }

  /**
   * Streams assistant reply over WebSocket. Emits content chunks (strings), status updates ({ phase, model }), and optionally { plan } when backend sends a structured plan; completes on done; errors on stream error.
   */
  chatStream(
    request: LlmChatRequest,
  ): Observable<
    | string
    | LlmStreamStatus
    | LlmStreamPlan
    | PatternPayload
    | PatternIllustrationPayload
  > {
    return defer(() => from(this.session.refreshRustToken())).pipe(
      switchMap(
        () =>
          new Observable<
            | string
            | LlmStreamStatus
            | LlmStreamPlan
            | PatternPayload
            | PatternIllustrationPayload
          >((subscriber) => {
            const baseUrl = resolveStreamWebSocketUrl(LLM_CHAT_STREAM_PATH);
            const token = this.session.rustToken;
            const url =
              token != null && token.length > 0
                ? `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`
                : baseUrl;
            const ws = new WebSocket(url);
            let opened = false;
            let sawErrorFrame = false;

            ws.onopen = () => {
              opened = true;
              try {
                ws.send(JSON.stringify(request));
              } catch (err) {
                subscriber.error(err);
                ws.close();
              }
            };

            ws.onmessage = (event: MessageEvent) => {
              try {
                const frame = JSON.parse(event.data as string) as StreamFrame;
                if (frame.type === 'chunk' && frame.content) {
                  subscriber.next(frame.content);
                } else if (frame.type === 'done') {
                  subscriber.complete();
                  ws.close();
                } else if (frame.type === 'error') {
                  sawErrorFrame = true;
                  subscriber.error(new Error(frame.error));
                  ws.close();
                } else if (frame.type === 'status') {
                  subscriber.next({
                    phase: frame.phase,
                    model: frame.model,
                    provider: frame.provider,
                    inputTokens: frame.input_tokens,
                    usageInputTokens: frame.usage_input_tokens,
                  });
                } else if (frame.type === 'plan') {
                  subscriber.next({ plan: frame.plan });
                } else if (frame.type === 'pattern') {
                  subscriber.next({
                    patterns: frame.payload.patterns ?? [],
                    chart_viewport: frame.chart_viewport,
                  });
                } else if (frame.type === 'pattern_illustration') {
                  subscriber.next({
                    dataUrl: frame.dataUrl,
                    label: frame.label,
                    mimeType: 'image/png',
                  });
                }
              } catch {
                sawErrorFrame = true;
                subscriber.error(new Error('Invalid stream frame'));
                ws.close();
              }
            };

            ws.onerror = () => {
              if (!sawErrorFrame) {
                const hint = opened
                  ? 'LLM stream connection failed'
                  : 'LLM stream connection rejected (session may have expired — reload the app)';
                subscriber.error(new Error(hint));
              }
            };

            ws.onclose = () => {
              if (!subscriber.closed && !sawErrorFrame && !opened) {
                subscriber.error(
                  new Error(
                    'LLM stream connection rejected (session may have expired — reload the app)',
                  ),
                );
                return;
              }
              if (!subscriber.closed && !sawErrorFrame) {
                subscriber.complete();
              }
            };

            return () => {
              ws.close();
            };
          }),
      ),
    );
  }
}
