// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, signal } from '@angular/core';
import {
  LLM_KEY_PROVIDER_IDS,
  type LlmProviderId,
} from '../constants/llm-providers.constants';
import {
  clearStoredCredentials,
  loadPlainCredentials,
  savePlainCredentials,
  type LlmCredentialsPlain,
} from './llm-credentials-vault.service';

export interface CustomProviderCredentials {
  base_url?: string;
  api_key?: string;
}

export interface LlmRequestCredentials {
  openai_api_key?: string;
  anthropic_api_key?: string;
  ollama_base_url?: string;
  provider_keys?: Record<string, string>;
  custom?: CustomProviderCredentials;
}

const PERSIST_DEBOUNCE_MS = 100;

/**
 * Holds LLM API keys in memory; persists encrypted in IndexedDB via the vault.
 */
@Injectable({
  providedIn: 'root',
})
export class LlmCredentialsService {
  private readonly openaiKeySignal = signal('');
  private readonly anthropicKeySignal = signal('');
  private readonly ollamaUrlSignal = signal('');
  private readonly providerKeysSignal = signal<Record<string, string>>({});
  private readonly customBaseUrlSignal = signal('');
  private readonly customApiKeySignal = signal('');
  private readonly readySignal = signal(false);

  private persistTimer: ReturnType<typeof setTimeout> | null = null;

  readonly openaiKey = this.openaiKeySignal.asReadonly();
  readonly anthropicKey = this.anthropicKeySignal.asReadonly();
  readonly ollamaUrl = this.ollamaUrlSignal.asReadonly();
  readonly providerKeys = this.providerKeysSignal.asReadonly();
  readonly customBaseUrl = this.customBaseUrlSignal.asReadonly();
  readonly customApiKey = this.customApiKeySignal.asReadonly();
  readonly ready = this.readySignal.asReadonly();

  /** Whether is ready. */
  isReady(): boolean {
    return this.readySignal();
  }

  /** Loads encrypted credentials from IndexedDB into memory signals. */
  async initialize(): Promise<void> {
    const plain = await loadPlainCredentials();
    if (plain) {
      this.applyPlain(plain);
    }
    this.readySignal.set(true);
  }

  /** Returns open ai key. */
  getOpenAiKey(): string {
    return this.openaiKeySignal();
  }

  /** Returns anthropic key. */
  getAnthropicKey(): string {
    return this.anthropicKeySignal();
  }

  /** Returns ollama url. */
  getOllamaUrl(): string {
    return this.ollamaUrlSignal();
  }

  /** Returns provider key. */
  getProviderKey(providerId: LlmProviderId): string {
    return this.providerKeysSignal()[providerId] ?? '';
  }

  /** Returns custom base url. */
  getCustomBaseUrl(): string {
    return this.customBaseUrlSignal();
  }

  /** Returns custom api key. */
  getCustomApiKey(): string {
    return this.customApiKeySignal();
  }

  /** Sets open ai key. */
  setOpenAiKey(value: string): void {
    this.openaiKeySignal.set(value.trim());
    this.schedulePersist();
  }

  /** Sets anthropic key. */
  setAnthropicKey(value: string): void {
    this.anthropicKeySignal.set(value.trim());
    this.schedulePersist();
  }

  /** Sets ollama url. */
  setOllamaUrl(value: string): void {
    this.ollamaUrlSignal.set(value.trim());
    this.schedulePersist();
  }

  /** Sets provider key. */
  setProviderKey(providerId: LlmProviderId, value: string): void {
    const trimmed = value.trim();
    const next = { ...this.providerKeysSignal() };
    if (trimmed) {
      next[providerId] = trimmed;
    } else {
      delete next[providerId];
    }
    this.providerKeysSignal.set(next);
    this.schedulePersist();
  }

  /** Sets custom base url. */
  setCustomBaseUrl(value: string): void {
    this.customBaseUrlSignal.set(value.trim());
    this.schedulePersist();
  }

  /** Sets custom api key. */
  setCustomApiKey(value: string): void {
    this.customApiKeySignal.set(value.trim());
    this.schedulePersist();
  }

  /** Returns request credentials. */
  getRequestCredentials(): LlmRequestCredentials {
    const creds: LlmRequestCredentials = {};
    const openai = this.getOpenAiKey();
    const anthropic = this.getAnthropicKey();
    const ollama = this.getOllamaUrl();
    if (openai) creds.openai_api_key = openai;
    if (anthropic) creds.anthropic_api_key = anthropic;
    if (ollama) creds.ollama_base_url = ollama;

    const keys = { ...this.providerKeysSignal() };
    if (Object.keys(keys).length > 0) {
      creds.provider_keys = keys;
    }

    const customBase = this.getCustomBaseUrl();
    const customKey = this.getCustomApiKey();
    if (customBase || customKey) {
      creds.custom = {};
      if (customBase) creds.custom.base_url = customBase;
      if (customKey) creds.custom.api_key = customKey;
    }
    return creds;
  }

  /** Whether has open ai key. */
  hasOpenAiKey(): boolean {
    return this.getOpenAiKey().length > 0;
  }

  /** Whether has anthropic key. */
  hasAnthropicKey(): boolean {
    return this.getAnthropicKey().length > 0;
  }

  /** Whether has provider key. */
  hasProviderKey(providerId: LlmProviderId): boolean {
    if (providerId === 'openai') return this.hasOpenAiKey();
    if (providerId === 'anthropic') return this.hasAnthropicKey();
    if (providerId === 'custom') {
      return (
        this.getCustomBaseUrl().length > 0 && this.getCustomApiKey().length > 0
      );
    }
    return this.getProviderKey(providerId).length > 0;
  }

  /** Key provider ids. */
  keyProviderIds(): readonly LlmProviderId[] {
    return LLM_KEY_PROVIDER_IDS;
  }

  /** Mask key. */
  maskKey(key: string): string {
    const trimmed = key.trim();
    if (trimmed.length <= 8) return '••••••••';
    return `${trimmed.slice(0, 4)}...${trimmed.slice(-4)}`;
  }

  private applyPlain(plain: LlmCredentialsPlain): void {
    this.openaiKeySignal.set(plain.openai ?? '');
    this.anthropicKeySignal.set(plain.anthropic ?? '');
    this.ollamaUrlSignal.set(plain.ollamaUrl ?? '');
    this.providerKeysSignal.set(plain.providerKeys ?? {});
    this.customBaseUrlSignal.set(plain.customBase ?? '');
    this.customApiKeySignal.set(plain.customKey ?? '');
  }

  private toPlain(): LlmCredentialsPlain {
    return {
      openai: this.openaiKeySignal(),
      anthropic: this.anthropicKeySignal(),
      ollamaUrl: this.ollamaUrlSignal(),
      providerKeys: { ...this.providerKeysSignal() },
      customBase: this.customBaseUrlSignal(),
      customKey: this.customApiKeySignal(),
    };
  }

  private isEmpty(plain: LlmCredentialsPlain): boolean {
    if (plain.openai || plain.anthropic || plain.ollamaUrl) {
      return false;
    }
    if (plain.customBase || plain.customKey) {
      return false;
    }
    return Object.keys(plain.providerKeys).length === 0;
  }

  private schedulePersist(): void {
    if (this.persistTimer !== null) {
      clearTimeout(this.persistTimer);
    }
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      void this.persistSnapshot();
    }, PERSIST_DEBOUNCE_MS);
  }

  private async persistSnapshot(): Promise<void> {
    const plain = this.toPlain();
    if (this.isEmpty(plain)) {
      await clearStoredCredentials();
      return;
    }
    await savePlainCredentials(plain);
  }
}
