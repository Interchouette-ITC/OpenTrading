// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_PREFIX } from '../constants/api.constants';
import type { PatternPayload } from './llm-chat.service';

export interface PatternScreenshotPayload {
  label: string;
  /** Base64 data URL for persistence and download; may be empty until encoded. */
  dataUrl: string;
  mimeType: 'image/png' | 'image/svg+xml';
  /** Blob URL for in-session img display (avoids sync decode on render). */
  displayUrl?: string;
  /** Stable img src cached at payload creation. */
  displaySrc?: string;
  /** Document width in px (rich SVG layout). */
  width?: number;
  /** Document height in px (rich SVG layout). */
  height?: number;
}

export interface ConversationMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
  /** Chat model used for this assistant turn (persisted per message). */
  llmModel?: string;
  /** Ordered list of status steps emitted during generation (phase + provider + model). */
  llmTrace?: Array<{ phase: string; model: string; provider?: string }>;
  /** Ordered list of status steps with final state for each phase. */
  llmTraceStates?: Array<{
    phase: string;
    model: string;
    provider?: string;
    state: 'thinking' | 'answered';
    inputTokens?: number;
    usageInputTokens?: number;
  }>;
  /** True when this message was requested with request_plan and contains a trading plan. */
  hasPlan?: boolean;
  /** Structured plan from backend when request_plan was true; required to show Save as plan. */
  plan?: TradingPlanPayload;
  /** True when this message was requested with pattern reco. */
  hasPattern?: boolean;
  /** Structured pattern payload from backend; required to show Save as pattern. */
  pattern?: PatternPayload;
  /** Annotated pattern reco chart screenshot (base64 data URL when persisted). */
  patternScreenshot?: PatternScreenshotPayload;
  /** Rich hybrid SVG chart (vision PNG + vector overlays as data URL). */
  patternScreenshotRich?: PatternScreenshotPayload;
  /** AI-illustrated goal3 chart card (decorative PNG). */
  patternScreenshotAi?: PatternScreenshotPayload;
}

/** Structured plan fields (all required). Sent by backend in stream; used for Save as plan. */
export interface TradingPlanPayload {
  direction: string;
  entry: string;
  targets: string[];
  invalidation: string;
  timing: string;
}

export interface Conversation {
  id: number;
  symbol: string;
  user_id: string;
  provider?: string;
  model?: string;
  messages: ConversationMessage[];
  created_at: string;
  updated_at?: string;
}

export interface ListConversationsResponse {
  conversations: Conversation[];
}

/** Maps HTTP/API persist failures to an error string. */
export function conversationPersistErrorMessage(
  err: unknown,
  fallback: string,
): string {
  const httpErr = err as { status?: number; error?: { message?: string } };
  const status = httpErr.status;
  const message =
    typeof httpErr.error?.message === 'string'
      ? httpErr.error.message
      : err instanceof Error
        ? err.message
        : '';
  if (
    status === 413 ||
    /too large|entity\.too\.large|PayloadTooLarge/i.test(message)
  ) {
    return 'Conversation too large to save. Contact support or start a new thread.';
  }
  return fallback;
}

/** HTTP client for conversation CRUD and message append under `/conversations`. */
@Injectable({
  providedIn: 'root',
})
export class ConversationService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = API_PREFIX;

  /** Lists conversations, optionally filtered by symbol. */
  list(symbol?: string): Observable<ListConversationsResponse> {
    const params = symbol ? `?symbol=${encodeURIComponent(symbol)}` : '';
    return this.http.get<ListConversationsResponse>(
      `${this.apiUrl}/conversations${params}`,
    );
  }

  /** Fetches one conversation by id. */
  get(id: number): Observable<Conversation> {
    return this.http.get<Conversation>(`${this.apiUrl}/conversations/${id}`);
  }

  /** Creates a conversation with optional initial messages and model selection. */
  create(
    symbol: string,
    messages: ConversationMessage[] = [],
    provider?: string,
    model?: string,
  ): Observable<Conversation> {
    const body: Record<string, unknown> = { symbol, messages };
    if (provider !== undefined) body['provider'] = provider;
    if (model !== undefined) body['model'] = model;
    return this.http.post<Conversation>(`${this.apiUrl}/conversations`, body);
  }

  /** Patches conversation messages and/or provider/model. */
  update(
    id: number,
    messages?: ConversationMessage[],
    provider?: string,
    model?: string,
  ): Observable<Conversation> {
    const body: Record<string, unknown> = {};
    if (messages !== undefined) body['messages'] = messages;
    if (provider !== undefined) body['provider'] = provider;
    if (model !== undefined) body['model'] = model;
    return this.http.patch<Conversation>(
      `${this.apiUrl}/conversations/${id}`,
      body,
    );
  }

  /** Updates metadata. */
  updateMetadata(
    id: number,
    provider?: string,
    model?: string,
  ): Observable<Conversation> {
    return this.update(id, undefined, provider, model);
  }

  /** Appends message. */
  appendMessage(
    id: number,
    message: ConversationMessage,
    provider?: string,
    model?: string,
  ): Observable<Conversation> {
    const body: Record<string, unknown> = { message };
    if (provider !== undefined) body['provider'] = provider;
    if (model !== undefined) body['model'] = model;
    return this.http.post<Conversation>(
      `${this.apiUrl}/conversations/${id}/messages`,
      body,
    );
  }

  /** POST one message row; invokes onError when the API call fails. */
  persistMessage(
    id: number,
    message: ConversationMessage,
    options: {
      provider?: string;
      model?: string;
      fallbackError: string;
      onError: (message: string) => void;
    },
  ): void {
    this.appendMessage(id, message, options.provider, options.model).subscribe({
      error: (err: unknown) => {
        options.onError(
          conversationPersistErrorMessage(err, options.fallbackError),
        );
      },
    });
  }

  /** Deletes . */
  delete(id: number): Observable<unknown> {
    return this.http.delete(`${this.apiUrl}/conversations/${id}`);
  }
}
