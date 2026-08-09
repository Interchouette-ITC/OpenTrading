// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import 'fake-indexeddb/auto';
import {
  clearStoredCredentials,
  decryptCredentialsRecord,
  deleteVaultDatabaseForTests,
  encryptCredentialsRecord,
  loadPlainCredentials,
  savePlainCredentials,
  type LlmCredentialsPlain,
} from './llm-credentials-vault.service';

const samplePlain: LlmCredentialsPlain = {
  openai: 'sk-openai-test',
  anthropic: 'sk-ant-test',
  ollamaUrl: 'http://127.0.0.1:11434',
  providerKeys: { groq: 'gsk-test' },
  customBase: 'https://example.com/v1',
  customKey: 'custom-key',
};

describe('llm-credentials-vault crypto', () => {
  it('round-trips credentials through encrypt and decrypt', async () => {
    const key = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt'],
    );
    const record = await encryptCredentialsRecord(key, samplePlain);
    await expect(decryptCredentialsRecord(key, record)).resolves.toEqual(
      samplePlain,
    );
  });
});

describe('llm-credentials-vault storage', () => {
  beforeEach(async () => {
    await deleteVaultDatabaseForTests();
  });

  afterEach(async () => {
    await deleteVaultDatabaseForTests();
  });

  it('returns null when no credentials are stored', async () => {
    await expect(loadPlainCredentials()).resolves.toBeNull();
  });

  it('round-trips credentials through IndexedDB', async () => {
    await savePlainCredentials(samplePlain);
    await expect(loadPlainCredentials()).resolves.toEqual(samplePlain);
  });

  it('clears stored credentials', async () => {
    await savePlainCredentials(samplePlain);
    await clearStoredCredentials();
    await expect(loadPlainCredentials()).resolves.toBeNull();
  });

  it('overwrites prior credentials on save', async () => {
    await savePlainCredentials(samplePlain);
    const updated: LlmCredentialsPlain = {
      ...samplePlain,
      openai: 'sk-openai-updated',
      providerKeys: {},
    };
    await savePlainCredentials(updated);
    await expect(loadPlainCredentials()).resolves.toEqual(updated);
  });
});
