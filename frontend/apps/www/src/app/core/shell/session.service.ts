// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { API_PREFIX, isDesktopShell } from '../constants/api.constants';
import {
  SESSION_MARKER_KEY,
  SESSION_TOKEN_KEY,
} from '../constants/storage-keys';

interface SessionBootstrapResponse {
  ok: boolean;
  session_token: string;
  rust_token: string;
}

interface RustTokenResponse {
  token: string | null;
}

/** Holds Nest session JWT and Rust short-lived token in memory (and localStorage when needed). */
@Injectable({
  providedIn: 'root',
})
export class SessionService {
  private readonly http = inject(HttpClient);

  private sessionTokenValue: string | null = null;
  private rustTokenValue: string | null = null;

  /** Current Nest session Bearer token, or null. */
  get sessionToken(): string | null {
    return this.sessionTokenValue;
  }

  /** Current Rust JWT, or null. */
  get rustToken(): string | null {
    return this.rustTokenValue;
  }

  /** Issues a fresh short-lived JWT for Rust LLM WebSocket routes (15m TTL). */
  async refreshRustToken(): Promise<string | null> {
    const headers: Record<string, string> = {};
    const bearer =
      this.sessionTokenValue ?? localStorage.getItem(SESSION_TOKEN_KEY);
    if (bearer) {
      headers['Authorization'] = `Bearer ${bearer}`;
    }

    const response = await firstValueFrom(
      this.http.get<RustTokenResponse>(`${API_PREFIX}/session/rust-token`, {
        withCredentials: true,
        headers,
      }),
    );

    if (response.token) {
      this.rustTokenValue = response.token;
      return response.token;
    }

    await this.initialize();
    return this.rustTokenValue;
  }

  /** Blocks app bootstrap until session tokens are ready. */
  async initialize(): Promise<void> {
    const hasMarker = localStorage.getItem(SESSION_MARKER_KEY);
    const bootstrapPath = hasMarker ? 'ensure' : 'renew';

    if (!hasMarker) {
      localStorage.removeItem(SESSION_TOKEN_KEY);
    }

    const storedToken = localStorage.getItem(SESSION_TOKEN_KEY);
    const headers: Record<string, string> = {};
    if (hasMarker && storedToken) {
      headers['Authorization'] = `Bearer ${storedToken}`;
    }

    const response = await firstValueFrom(
      this.http.post<SessionBootstrapResponse>(
        `${API_PREFIX}/session/${bootstrapPath}`,
        {},
        { withCredentials: true, headers },
      ),
    );

    localStorage.setItem(SESSION_MARKER_KEY, '1');
    this.sessionTokenValue = response.session_token;
    this.rustTokenValue = response.rust_token;

    if (isDesktopShell()) {
      localStorage.setItem(SESSION_TOKEN_KEY, response.session_token);
    }
  }
}
