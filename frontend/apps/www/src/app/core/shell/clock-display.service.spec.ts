// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { TestBed } from '@angular/core/testing';
import { ClockDisplayService } from './clock-display.service';
import {
  browserIanaTimeZone,
  datePipeOffsetForTimeZone,
} from './clock-timezone.util';
import { DisplaySettingsService } from './display-settings.service';
import { LocalStorageService } from './local-storage.service';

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

describe('ClockDisplayService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        ClockDisplayService,
        DisplaySettingsService,
        {
          provide: LocalStorageService,
          useValue: new InMemoryLocalStorageService(),
        },
      ],
    });
    TestBed.inject(DisplaySettingsService).initialize();
  });

  it('uses UTC offset and suffix by default', () => {
    const service = TestBed.inject(ClockDisplayService);
    expect(service.datePipeOffset()).toBe('+0000');
    expect(service.timezoneSuffix()).toBe('UTC');
  });

  it('uses local offset after toggle', () => {
    const service = TestBed.inject(ClockDisplayService);
    service.toggle();
    expect(service.clockMode()).toBe('local');
    expect(service.datePipeOffset()).toBe(
      datePipeOffsetForTimeZone(browserIanaTimeZone()),
    );
    expect(service.browserTimeZoneHint()).toBeTruthy();
  });

  it('browser hint stays independent of UTC mode', () => {
    const service = TestBed.inject(ClockDisplayService);
    expect(service.clockMode()).toBe('utc');
    expect(service.timezoneSuffix()).toBe('UTC');
    expect(service.browserTimeZoneHint()).toBeTruthy();
    expect(service.browserTimeZoneHint()).not.toContain('Local');
  });

  it('supports custom timezone', () => {
    const display = TestBed.inject(DisplaySettingsService);
    display.updateSettings({
      clockMode: 'custom',
      clockTimeZone: 'Asia/Tokyo',
    });
    const service = TestBed.inject(ClockDisplayService);
    expect(service.activeTimeZone()).toBe('Asia/Tokyo');
    expect(service.timezoneSuffix()).toBeTruthy();
  });
});
