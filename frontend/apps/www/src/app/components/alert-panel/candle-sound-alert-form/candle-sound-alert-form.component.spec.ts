// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1
/**
 * @vitest-environment jsdom
 */

import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signal } from '@angular/core';
import { CandleSoundAlertFormComponent } from './candle-sound-alert-form.component';
import { AlertStoreService } from '../../../core/alerts/alert-store.service';
import { WatchlistService } from '../../../core/market/watchlist.service';
import { ChartService } from '../../../core/chart/load/chart.service';
import { IndicatorSnapshotService } from '../../../core/chart/indicators/indicator-snapshot.service';
import { AlertAudioService } from '../../../core/alerts/alert-audio.service';
import { AlertSoundPickerComponent } from '../alert-sound-picker/alert-sound-picker.component';
import type { CandleSoundAlert } from '../../../core/types/alert.types';
import { PriceCandleMode } from '../../../core/types/center-chart.types';
import { MarketType } from '../../../core/market/market-type.util';

const editingAlert: CandleSoundAlert = {
  id: 'alert-edit-1',
  kind: 'candle_sound',
  name: 'ETH Heikin',
  enabled: true,
  symbol: 'ETHUSDT',
  exchangeId: 2,
  interval: '5m',
  candleSource: PriceCandleMode.HeikinAshi,
  marketType: MarketType.Spot,
  cooldownMs: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  soundUpId: 'tone-03-prism',
  soundDownId: 'tone-04-ember',
  soundFlatId: 'tone-07-pixel',
  playOnUp: true,
  playOnDown: false,
  playOnFlat: true,
  volumeUp: 0.5,
  volumeDown: 0.25,
  volumeFlat: 0.6,
};

describe('CandleSoundAlertFormComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CandleSoundAlertFormComponent],
      providers: [
        {
          provide: AlertStoreService,
          useValue: {
            preferences: () => ({
              globalMute: false,
              globalVolume: 0.75,
              pauseWhenHidden: false,
            }),
            groups: signal([]),
            create$: vi.fn(),
            upsert$: vi.fn(),
            createGroup$: vi.fn(),
          },
        },
        {
          provide: WatchlistService,
          useValue: {
            watchlistLists: signal([
              {
                id: 1,
                user_id: 'u1',
                name: 'Main',
                color_index: 0,
                created_at: '2026-01-01T00:00:00.000Z',
              },
            ]),
            currentActiveListId: signal(1),
            listItemsFor: () => [
              {
                symbol: 'ETHUSDT',
                exchange_id: 2,
                exchange: 'binance',
                market_type: 'spot',
                price: 0,
              },
            ],
          },
        },
        {
          provide: ChartService,
          useValue: { getOhlc: vi.fn() },
        },
        {
          provide: IndicatorSnapshotService,
          useValue: { evaluateFilters: vi.fn() },
        },
        {
          provide: AlertAudioService,
          useValue: {
            unlock: vi.fn(),
            test: vi.fn(async () => true),
            play: vi.fn(() => true),
          },
        },
      ],
    }).compileComponents();
  });

  it('loads candle source and sounds when editing an alert', () => {
    const fixture = TestBed.createComponent(CandleSoundAlertFormComponent);
    fixture.componentRef.setInput('editingAlert', editingAlert);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();

    const selects = fixture.nativeElement.querySelectorAll('select');
    expect((selects[2] as HTMLSelectElement).value).toBe(
      PriceCandleMode.HeikinAshi,
    );

    const pickers = fixture.debugElement.queryAll(
      By.directive(AlertSoundPickerComponent),
    );
    expect(pickers.length).toBeGreaterThanOrEqual(3);

    const upPicker = pickers[0]?.componentInstance;
    const downPicker = pickers[1]?.componentInstance;
    const flatPicker = pickers[2]?.componentInstance;
    expect(upPicker).toBeTruthy();
    expect(downPicker).toBeTruthy();
    expect(flatPicker).toBeTruthy();

    expect(upPicker?.soundId()).toBe('tone-03-prism');
    expect(downPicker?.soundId()).toBe('tone-04-ember');
    expect(flatPicker?.soundId()).toBe('tone-07-pixel');
    expect(downPicker?.enabled()).toBe(false);
    expect(flatPicker?.enabled()).toBe(true);
  });
});
