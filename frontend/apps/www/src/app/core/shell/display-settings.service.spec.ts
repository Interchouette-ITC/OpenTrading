// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { TestBed } from '@angular/core/testing';
import { DisplaySettingsService } from './display-settings.service';
import { LocalStorageService } from './local-storage.service';
import { DEFAULT_DISPLAY_SETTINGS } from '../constants/first-load.defaults';
import { DISPLAY_SETTINGS_STORAGE_KEY } from '../constants/storage-keys';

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
}

function createService(
  storage = new InMemoryLocalStorageService(),
): DisplaySettingsService {
  TestBed.configureTestingModule({
    providers: [
      DisplaySettingsService,
      { provide: LocalStorageService, useValue: storage },
    ],
  });
  return TestBed.inject(DisplaySettingsService);
}

describe('DisplaySettingsService', () => {
  it('defaults to auto theme and UTC clock', () => {
    const service = createService();
    service.initialize();
    expect(service.settings()).toEqual(DEFAULT_DISPLAY_SETTINGS);
    expect(service.themeMode()).toBe('auto');
  });

  it('updateSettings persists clock and schedule', () => {
    const storage = new InMemoryLocalStorageService();
    const service = createService(storage);
    service.initialize();
    service.updateSettings({
      themeMode: 'auto',
      lightStart: '07:30',
      darkStart: '19:45',
      clockMode: 'local',
    });
    expect(storage.get(DISPLAY_SETTINGS_STORAGE_KEY, null)).toEqual({
      themeMode: 'auto',
      lightStart: '07:30',
      darkStart: '19:45',
      clockMode: 'local',
    });
  });

  it('toggleClockMode flips between utc and local', () => {
    const service = createService();
    service.initialize();
    service.toggleClockMode();
    expect(service.clockMode()).toBe('local');
    service.toggleClockMode();
    expect(service.clockMode()).toBe('utc');
  });
});
