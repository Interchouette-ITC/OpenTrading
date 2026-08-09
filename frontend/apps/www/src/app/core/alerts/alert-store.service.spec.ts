// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1
/**
 * @vitest-environment jsdom
 */

import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { TestBed } from '@angular/core/testing';
import {
  BrowserTestingModule,
  platformBrowserTesting,
} from '@angular/platform-browser/testing';
import { of, throwError, firstValueFrom } from 'rxjs';
import { AlertStoreService } from './alert-store.service';
import { AlertApiService } from './alert-api.service';
import { buildCandleSoundAlertDraft } from './alert-factory.util';
import { PriceCandleMode } from '../types/center-chart.types';
import type { AlertDefinition, CandleSoundAlert } from '../types/alert.types';

const draftInput = (input: Parameters<typeof buildCandleSoundAlertDraft>[0]) =>
  buildCandleSoundAlertDraft({
    candleSource: PriceCandleMode.Candles,
    ...input,
  });

const emptyStore = {
  version: 1 as const,
  preferences: {
    globalMute: false,
    globalVolume: 0.75,
    pauseWhenHidden: false,
  },
  groups: [] as { id: string; name: string; colorIndex: number }[],
  alerts: [] as AlertDefinition[],
  history: [],
};

function createApiMock() {
  return {
    getStore: vi.fn(() => of(emptyStore)),
    updatePreferences: vi.fn((patch: Partial<typeof emptyStore.preferences>) =>
      of({ ...emptyStore.preferences, ...patch }),
    ),
    createGroup: vi.fn((name: string, colorIndex: number, id?: string) =>
      of({ id: id ?? 'group-1', name, colorIndex }),
    ),
    renameGroup: vi.fn((groupId: string, name: string) =>
      of({ id: groupId, name, colorIndex: 0 }),
    ),
    deleteGroup: vi.fn(() => of({ message: 'Group deleted' })),
    setGroupEnabled: vi.fn(() => of({ message: 'Group alerts updated' })),
    createAlert: vi.fn((alert: AlertDefinition) => of(alert)),
    upsertAlert: vi.fn((alert: AlertDefinition) => of(alert)),
    patchAlert: vi.fn((alertId: string, patch: Partial<AlertDefinition>) =>
      of({ id: alertId, ...patch }),
    ),
    deleteAlert: vi.fn(() => of({ message: 'Alert deleted' })),
    recordFiring: vi.fn(
      (
        alertId: string,
        symbol: string,
        summary: string,
        payload?: Record<string, unknown>,
      ) =>
        of({
          id: 'firing-1',
          alertId,
          firedAt: new Date().toISOString(),
          symbol,
          summary,
          payload,
        }),
    ),
    clearHistory: vi.fn(() => of({ message: 'History cleared' })),
    deleteFiring: vi.fn(() => of({ message: 'Firing deleted' })),
  };
}

describe('AlertStoreService', () => {
  let service: AlertStoreService;
  let apiMock: ReturnType<typeof createApiMock>;

  beforeAll(() => {
    try {
      TestBed.initTestEnvironment(
        BrowserTestingModule,
        platformBrowserTesting(),
      );
    } catch {
      // TestBed already initialized by another spec file in the same run.
    }
  });

  beforeEach(() => {
    apiMock = createApiMock();
    TestBed.configureTestingModule({
      providers: [
        AlertStoreService,
        { provide: AlertApiService, useValue: apiMock },
      ],
    });
    service = TestBed.inject(AlertStoreService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('loads store from API on bootstrap', () => {
    service.ensureInitialized();
    expect(apiMock.getStore).toHaveBeenCalledTimes(1);
    expect(service.isInitialized()).toBe(true);
    expect(service.alerts()).toHaveLength(0);
  });

  it('creates groups and assigns alerts', () => {
    service.ensureInitialized();
    const group = service.createGroup('Scalp 3m', 2);
    const draft = draftInput({
      symbol: 'BTCUSDT',
      exchangeId: 1,
      interval: '3m',
      groupId: group.id,
    });
    const alert = service.create(draft);
    expect(service.groups()).toHaveLength(1);
    expect(alert.groupId).toBe(group.id);
    expect(apiMock.createGroup).toHaveBeenCalled();
    expect(apiMock.createAlert).toHaveBeenCalled();
  });

  it('records firing history with payload', () => {
    service.ensureInitialized();
    const alert = service.create(
      draftInput({
        symbol: 'BTCUSDT',
        exchangeId: 1,
        interval: '3m',
      }),
    );
    service.recordFiring(alert.id, 'BTCUSDT', '3m candle closed up', {
      direction: 'up',
      interval: '3m',
      soundId: 'tone-01-lumen',
    });
    expect(service.history()).toHaveLength(1);
    expect(service.getById(alert.id)?.lastFiredAt).toBeTruthy();
    expect(apiMock.recordFiring).toHaveBeenCalled();
  });

  it('falls back unknown sound ids when loading from API', () => {
    const base = draftInput({
      symbol: 'BTCUSDT',
      exchangeId: 1,
      interval: '3m',
    });
    const alertWithUnknownSound: CandleSoundAlert = {
      ...base,
      id: 'alert-1',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      soundUpId: 'not-a-catalog-id',
    };
    apiMock.getStore.mockReturnValueOnce(
      of({
        ...emptyStore,
        alerts: [alertWithUnknownSound],
      }),
    );
    service.ensureInitialized();
    const loaded = service.getById('alert-1');
    expect(loaded?.kind).toBe('candle_sound');
    if (loaded?.kind === 'candle_sound') {
      expect(loaded.soundUpId).toBe('tone-01-lumen');
    }
  });

  it('create$ resolves only after API success', async () => {
    service.ensureInitialized();
    const draft = draftInput({
      symbol: 'ETHUSDT',
      exchangeId: 1,
      interval: '1m',
    });
    const saved = await firstValueFrom(service.create$(draft));
    expect(saved.symbol).toBe('ETHUSDT');
    expect(apiMock.createAlert).toHaveBeenCalledTimes(1);
    expect(service.getById(saved.id)?.symbol).toBe('ETHUSDT');
  });

  it('upsert$ rolls back when API fails', async () => {
    service.ensureInitialized();
    const created = service.create(
      draftInput({
        symbol: 'BTCUSDT',
        exchangeId: 1,
        interval: '3m',
      }),
    );
    apiMock.upsertAlert.mockReturnValueOnce(
      throwError(() => new Error('network error')),
    );
    const updated = {
      ...created,
      name: 'Updated name',
    } as AlertDefinition;
    await expect(firstValueFrom(service.upsert$(updated))).rejects.toThrow(
      'network error',
    );
    expect(service.getById(created.id)?.name).not.toBe('Updated name');
  });
});
