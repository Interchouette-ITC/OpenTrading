// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Encrypts LLM credentials at rest in IndexedDB (AES-GCM, app-managed wrapping key).
 * Does not protect against XSS after decrypt; avoids plaintext keys in localStorage.
 */

const DB_NAME = 'ot-secrets';
const DB_VERSION = 1;
const KEY_STORE = 'wrapping-key';
const CREDS_STORE = 'llm-credentials';
const WRAPPING_KEY_ID = 'llm-v1';
const CREDS_RECORD_ID = 'llm-v1';

export interface LlmCredentialsPlain {
  openai: string;
  anthropic: string;
  ollamaUrl: string;
  providerKeys: Record<string, string>;
  customBase: string;
  customKey: string;
}

interface EncryptedRecord {
  v: 1;
  iv: string;
  ciphertext: string;
}

function b64(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  for (const byte of view) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function fromB64(value: string): Uint8Array {
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/** Encrypts a plain credentials object with the given AES-GCM key. */
export async function encryptCredentialsRecord(
  key: CryptoKey,
  plain: LlmCredentialsPlain,
): Promise<EncryptedRecord> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify(plain));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    data,
  );
  return {
    v: 1,
    iv: b64(iv),
    ciphertext: b64(ciphertext),
  };
}

/** Decrypts a credentials record with the given AES-GCM key. */
export async function decryptCredentialsRecord(
  key: CryptoKey,
  record: EncryptedRecord,
): Promise<LlmCredentialsPlain> {
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: new Uint8Array(fromB64(record.iv)) },
    key,
    new Uint8Array(fromB64(record.ciphertext)),
  );
  return JSON.parse(new TextDecoder().decode(plain)) as LlmCredentialsPlain;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(KEY_STORE)) {
        db.createObjectStore(KEY_STORE);
      }
      if (!db.objectStoreNames.contains(CREDS_STORE)) {
        db.createObjectStore(CREDS_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

async function idbGet<T>(store: string, key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).get(key);
    let result: T | undefined;
    req.onsuccess = () => {
      result = req.result as T | undefined;
    };
    tx.oncomplete = () => {
      db.close();
      resolve(result);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('IndexedDB get failed'));
    };
  });
}

async function idbPut(
  store: string,
  key: string,
  value: unknown,
): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(value, key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('IndexedDB put failed'));
    };
  });
}

async function idbDelete(store: string, key: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('IndexedDB delete failed'));
    };
  });
}

async function getOrCreateWrappingKey(): Promise<CryptoKey> {
  const existing = await idbGet<CryptoKey>(KEY_STORE, WRAPPING_KEY_ID);
  if (existing) {
    return existing;
  }

  const key = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
  await idbPut(KEY_STORE, WRAPPING_KEY_ID, key);
  return key;
}

/** Loads and decrypts stored credentials, or null when none exist. */
export async function loadPlainCredentials(): Promise<LlmCredentialsPlain | null> {
  const record = await idbGet<EncryptedRecord>(CREDS_STORE, CREDS_RECORD_ID);
  if (!record?.ciphertext) {
    return null;
  }

  const key = await getOrCreateWrappingKey();
  return decryptCredentialsRecord(key, record);
}

/** Encrypts and stores credentials. */
export async function savePlainCredentials(
  plain: LlmCredentialsPlain,
): Promise<void> {
  const key = await getOrCreateWrappingKey();
  const record = await encryptCredentialsRecord(key, plain);
  await idbPut(CREDS_STORE, CREDS_RECORD_ID, record);
}

/** Removes the encrypted credentials record. */
export async function clearStoredCredentials(): Promise<void> {
  await idbDelete(CREDS_STORE, CREDS_RECORD_ID);
}

/** Deletes vault DB (test helper). */
export async function deleteVaultDatabaseForTests(): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () =>
      reject(req.error ?? new Error('IndexedDB delete failed'));
  });
}
