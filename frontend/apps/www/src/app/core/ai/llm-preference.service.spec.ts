// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LlmPreferenceService } from './llm-preference.service';
import { LocalStorageService } from '../shell/local-storage.service';

class InMemoryLocalStorageService {
  private readonly data = new Map<string, unknown>();

  get<T>(key: string, defaultValue: T): T {
    if (!this.data.has(key)) {
      return defaultValue;
    }
    return this.data.get(key) as T;
  }

  set(key: string, value: unknown): void {
    this.data.set(key, value);
  }

  remove(key: string): void {
    this.data.delete(key);
  }

  snapshot(): Map<string, unknown> {
    return new Map(this.data);
  }
}

function createService(initial: Map<string, unknown>): {
  service: LlmPreferenceService;
  backing: InMemoryLocalStorageService;
} {
  TestBed.resetTestingModule();
  const backing = new InMemoryLocalStorageService();
  for (const [key, value] of initial) {
    backing.set(key, value);
  }
  TestBed.configureTestingModule({
    providers: [
      LlmPreferenceService,
      { provide: LocalStorageService, useValue: backing },
    ],
  });
  return { service: TestBed.inject(LlmPreferenceService), backing };
}

describe('LlmPreferenceService', () => {
  let service: LlmPreferenceService;
  let backing: InMemoryLocalStorageService;

  beforeEach(() => {
    ({ service, backing } = createService(new Map()));
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('persists per-role provider and model independently', () => {
    service.setRoleProvider('chat', 'groq');
    service.setRoleModel('chat', 'llama-3.3-70b-versatile');
    service.setRoleProvider('finance', 'ollama');
    service.setRoleModel('finance', 'llama3.1:8b');
    service.setRoleProvider('vision', 'openai');
    service.setRoleModel('vision', 'gpt-4o');

    expect(service.getRoleProvider('chat')).toBe('groq');
    expect(service.getRoleModel('chat')).toBe('llama-3.3-70b-versatile');
    expect(service.getRoleProvider('finance')).toBe('ollama');
    expect(service.getRoleModel('finance')).toBe('llama3.1:8b');
    expect(service.getRoleProvider('vision')).toBe('openai');
    expect(service.getRoleModel('vision')).toBe('gpt-4o');
    expect(backing.snapshot().has('tp_llm_role_prefs')).toBe(true);
  });

  it('restores per-provider models when switching provider within a role', () => {
    service.setRoleProvider('chat', 'groq');
    service.setRoleModel('chat', 'groq-chat');
    service.setRoleProvider('chat', 'openai');
    service.setRoleModel('chat', 'gpt-4o');
    service.setRoleProvider('chat', 'groq');

    expect(service.getRoleModel('chat')).toBe('groq-chat');
    expect(service.getModelForRoleProvider('chat', 'openai')).toBe('gpt-4o');
  });
});
