// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { beforeEach, describe, expect, it, vi, afterEach } from 'vitest';
import { Injector, NgZone } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BehaviorSubject, of, throwError } from 'rxjs';
import {
  CenterOhlcLoadService,
  isIntervalOnlyOhlcLoadKeyChange,
  parseOhlcLoadKey,
} from './center-ohlc-load.service';
import { ChartService, type OhlcCandle } from './chart.service';
import { ChartStreamService } from './chart-stream.service';
import { ChartTimeScaleSyncService } from '../sync/chart-time-scale-sync.service';
import { ChartLoadCoordinatorService } from './chart-load-coordinator.service';
import { ChartLoadDiagnosticsService } from './chart-load-diagnostics.service';
import { CENTER_SECTIONS_REST_FALLBACK_DELAY_MS } from '../../constants/chart.constants';
import { MarketType } from '../../market/market-type.util';

function ohlc(openTime: number): OhlcCandle {
  return {
    open_time: openTime,
    open: 1,
    high: 2,
    low: 0.5,
    close: 1.5,
    volume: 10,
  };
}

describe('CenterOhlcLoadService', () => {
  let service: CenterOhlcLoadService;
  let subscribeSpy: ReturnType<typeof vi.fn>;
  let getOhlcSpy: ReturnType<typeof vi.fn>;
  let loadCoordinator: {
    beginLoad: ReturnType<typeof vi.fn>;
    reset: ReturnType<typeof vi.fn>;
    offerSnapshot: ReturnType<typeof vi.fn>;
    isInitialLoadActive: ReturnType<typeof vi.fn>;
    setCommitHandler: ReturnType<typeof vi.fn>;
    setSettleHandler: ReturnType<typeof vi.fn>;
  };
  let timeScaleSync: {
    pauseSync: ReturnType<typeof vi.fn>;
    resumeSync: ReturnType<typeof vi.fn>;
    clearAuthoritativeRange: ReturnType<typeof vi.fn>;
    captureViewportCarryForIntervalChange: ReturnType<typeof vi.fn>;
    clearViewportCarry: ReturnType<typeof vi.fn>;
    extendAllCandlePanesForAddedBars: ReturnType<typeof vi.fn>;
    beginLiveTick: ReturnType<typeof vi.fn>;
    notifyLiveDataApplied: ReturnType<typeof vi.fn>;
    getCurrentLiveTickId: ReturnType<typeof vi.fn>;
    commitLiveTickViewport: ReturnType<typeof vi.fn>;
    runWithoutRangePropagation: ReturnType<typeof vi.fn>;
    logSyncInvariantViolation: ReturnType<typeof vi.fn>;
    logLiveTickSyncCheck: ReturnType<typeof vi.fn>;
    checkLiveTickAlignment: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    subscribeSpy = vi.fn();
    getOhlcSpy = vi.fn(() => of([]));
    loadCoordinator = {
      beginLoad: vi.fn(),
      reset: vi.fn(),
      offerSnapshot: vi.fn(),
      isInitialLoadActive: vi.fn(() => true),
      setCommitHandler: vi.fn(),
      setSettleHandler: vi.fn(),
    };
    timeScaleSync = {
      pauseSync: vi.fn(),
      resumeSync: vi.fn(),
      clearAuthoritativeRange: vi.fn(),
      captureViewportCarryForIntervalChange: vi.fn(),
      clearViewportCarry: vi.fn(),
      extendAllCandlePanesForAddedBars: vi.fn(),
      beginLiveTick: vi.fn(),
      notifyLiveDataApplied: vi.fn(),
      getCurrentLiveTickId: vi.fn(() => 0),
      commitLiveTickViewport: vi.fn(),
      runWithoutRangePropagation: vi.fn((fn: () => void) => fn()),
      logSyncInvariantViolation: vi.fn(),
      logLiveTickSyncCheck: vi.fn(),
      checkLiveTickAlignment: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        CenterOhlcLoadService,
        {
          provide: ChartStreamService,
          useValue: {
            subscribe: subscribeSpy,
            candles$: of([]),
          },
        },
        {
          provide: ChartService,
          useValue: { getOhlc: getOhlcSpy },
        },
        {
          provide: ChartTimeScaleSyncService,
          useValue: timeScaleSync,
        },
        {
          provide: ChartLoadCoordinatorService,
          useValue: loadCoordinator,
        },
        {
          provide: ChartLoadDiagnosticsService,
          useValue: {
            isEnabled: () => false,
            beginLoad: vi.fn(() => 'load-1'),
            log: vi.fn(),
            endLoad: vi.fn(),
            setPaneSnapProvider: vi.fn(),
            dumpObject: () => ({ events: [] }),
            elapsedMs: () => 0,
          },
        },
      ],
    });
    service = TestBed.inject(CenterOhlcLoadService);
  });

  it('rebinds same loadKey without restarting WS subscription', () => {
    const params = {
      symbol: 'BTCUSDT',
      exchangeId: 1,
      interval: '4h',
      marketType: MarketType.Spot,
    };
    const first = service.bind(params);
    expect(first.rebound).toBe(false);
    expect(subscribeSpy).toHaveBeenCalledTimes(1);

    const second = service.bind(params);
    expect(second.rebound).toBe(true);
    expect(second.generation).toBe(2);
    expect(subscribeSpy).toHaveBeenCalledTimes(1);
  });

  it('teardown runs only when release matches generation', async () => {
    const params = {
      symbol: 'BTCUSDT',
      exchangeId: 1,
      interval: '4h',
      marketType: MarketType.Spot,
    };
    const first = service.bind(params);
    service.scheduleRelease(first.loadKey, first.generation);
    service.bind(params);

    await Promise.resolve();

    expect(service.data().loading).toBe(true);
  });

  it('parseOhlcLoadKey round-trips bind params', () => {
    const params = {
      symbol: 'BTCUSDT',
      exchangeId: 1,
      interval: '4h',
      marketType: MarketType.Spot,
    };
    expect(parseOhlcLoadKey('BTCUSDT:1:spot:4h')).toEqual(params);
    expect(() => parseOhlcLoadKey('BTCUSDT:1:4h')).toThrow(
      /invalid OHLC load key/i,
    );
  });

  it('isIntervalOnlyOhlcLoadKeyChange detects interval-only key changes', () => {
    expect(
      isIntervalOnlyOhlcLoadKeyChange('BTCUSDT:1:spot:4h', 'BTCUSDT:1:spot:1h'),
    ).toBe(true);
    expect(
      isIntervalOnlyOhlcLoadKeyChange('BTCUSDT:1:spot:4h', 'ETHUSDT:1:spot:4h'),
    ).toBe(false);
  });

  it('captures viewport carry on interval change and clears on symbol change', () => {
    service.bind({
      symbol: 'BTCUSDT',
      exchangeId: 1,
      interval: '4h',
      marketType: MarketType.Spot,
    });
    expect(timeScaleSync.clearViewportCarry).toHaveBeenCalledTimes(1);
    expect(
      timeScaleSync.captureViewportCarryForIntervalChange,
    ).not.toHaveBeenCalled();

    timeScaleSync.clearViewportCarry.mockClear();
    service.bind({
      symbol: 'BTCUSDT',
      exchangeId: 1,
      interval: '1h',
      marketType: MarketType.Spot,
    });
    expect(
      timeScaleSync.captureViewportCarryForIntervalChange,
    ).toHaveBeenCalledTimes(1);
    expect(timeScaleSync.clearViewportCarry).not.toHaveBeenCalled();

    timeScaleSync.captureViewportCarryForIntervalChange.mockClear();
    service.bind({
      symbol: 'ETHUSDT',
      exchangeId: 1,
      interval: '1h',
      marketType: MarketType.Spot,
    });
    expect(timeScaleSync.clearViewportCarry).toHaveBeenCalledTimes(1);
    expect(
      timeScaleSync.captureViewportCarryForIntervalChange,
    ).not.toHaveBeenCalled();
  });

  it('resets load coordinator when REST returns empty during initial load', () => {
    vi.useFakeTimers();
    const params = {
      symbol: 'BTCUSDT',
      exchangeId: 1,
      interval: '4h',
      marketType: MarketType.Spot,
    };
    service.bind(params);
    vi.advanceTimersByTime(CENTER_SECTIONS_REST_FALLBACK_DELAY_MS);

    expect(getOhlcSpy).toHaveBeenCalled();
    expect(loadCoordinator.reset).toHaveBeenCalled();
    expect(service.data().loading).toBe(false);
    expect(service.data().error).toBe(true);
    vi.useRealTimers();
  });
});

describe('CenterOhlcLoadService integration', () => {
  let service: CenterOhlcLoadService;
  let coordinator: ChartLoadCoordinatorService;
  let sync: ChartTimeScaleSyncService;
  let candles$: BehaviorSubject<OhlcCandle[]>;
  let getOhlcSpy: ReturnType<typeof vi.fn>;
  const params = {
    symbol: 'BTCUSDT',
    exchangeId: 1,
    interval: '4h',
    marketType: MarketType.Spot,
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'requestAnimationFrame',
      (cb: FrameRequestCallback): number =>
        setTimeout(() => cb(performance.now()), 0) as unknown as number,
    );
    vi.stubGlobal('cancelAnimationFrame', (id: number): void => {
      clearTimeout(id);
    });
    candles$ = new BehaviorSubject<OhlcCandle[]>([]);
    getOhlcSpy = vi.fn(() => of([]));

    const injector = Injector.create({
      providers: [
        CenterOhlcLoadService,
        ChartLoadCoordinatorService,
        ChartTimeScaleSyncService,
        {
          provide: NgZone,
          useValue: {
            run: (fn: () => unknown) => fn(),
            runOutsideAngular: (fn: () => unknown) => fn(),
          },
        },
        {
          provide: ChartStreamService,
          useValue: {
            subscribe: vi.fn(),
            candles$,
          },
        },
        {
          provide: ChartService,
          useValue: { getOhlc: getOhlcSpy },
        },
        {
          provide: ChartLoadDiagnosticsService,
          useValue: {
            isEnabled: () => false,
            beginLoad: vi.fn(() => 'load-1'),
            log: vi.fn(),
            endLoad: vi.fn(),
            setPaneSnapProvider: vi.fn(),
            dumpObject: () => ({ events: [] }),
            elapsedMs: () => 0,
          },
        },
      ],
    });
    service = injector.get(CenterOhlcLoadService);
    coordinator = injector.get(ChartLoadCoordinatorService);
    sync = injector.get(ChartTimeScaleSyncService);
  });

  afterEach(() => {
    service.clear();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('applies WS snapshot via coordinator coalesce during initial load', () => {
    service.bind(params);
    expect(coordinator.getPhase()).toBe('loading');

    candles$.next([ohlc(1_000)]);
    expect(service.data().candles).toHaveLength(0);

    vi.advanceTimersByTime(50);
    expect(service.data().candles).toHaveLength(1);
    expect(service.data().loading).toBe(false);
    expect(coordinator.getPhase()).toBe('committed');
  });

  it('applies WS snapshot directly after coordinator is idle', () => {
    service.bind(params);
    candles$.next([ohlc(1_000)]);
    vi.advanceTimersByTime(50);
    coordinator.reset();

    candles$.next([ohlc(1_000), ohlc(2_000)]);
    expect(service.data().candles).toHaveLength(2);
    expect(service.data().loading).toBe(false);
  });

  it('calls beginLiveTick on live snapshot', () => {
    const beginSpy = vi.spyOn(sync, 'beginLiveTick');

    service.bind(params);
    candles$.next([ohlc(1_000)]);
    vi.advanceTimersByTime(50);
    coordinator.reset();

    candles$.next([ohlc(1_000), ohlc(2_000)]);

    expect(beginSpy).toHaveBeenCalledWith(1, 1, 2, 2_000, 1_000, 1);
  });

  it('calls beginLiveTick on forming tick with unchanged bar count', () => {
    const beginSpy = vi.spyOn(sync, 'beginLiveTick');

    service.bind(params);
    candles$.next([ohlc(1_000)]);
    vi.advanceTimersByTime(50);
    coordinator.reset();

    candles$.next([{ ...ohlc(1_000), close: 2 }]);

    expect(beginSpy).toHaveBeenCalledWith(1, 1, 1, 1_000, 1_000, 60);
  });

  it('skips duplicate WS snapshots with the same fingerprint', () => {
    const offerSpy = vi.spyOn(coordinator, 'offerSnapshot');
    service.bind(params);
    const snapshot = [ohlc(1_000), ohlc(2_000)];

    candles$.next(snapshot);
    vi.advanceTimersByTime(50);
    expect(service.data().candles).toHaveLength(2);
    expect(offerSpy).toHaveBeenCalledTimes(1);

    candles$.next(snapshot);
    expect(offerSpy).toHaveBeenCalledTimes(1);
    expect(service.data().candles).toHaveLength(2);
  });

  it('keeps committed interval during reload until snapshot applies', () => {
    service.bind(params);
    candles$.next([ohlc(1_000)]);
    vi.advanceTimersByTime(50);
    expect(service.data().interval).toBe('4h');
    expect(service.data().candles).toHaveLength(1);

    service.bind({ ...params, interval: '1h' });
    expect(service.data().loading).toBe(true);
    expect(service.data().interval).toBe('4h');
    // Prior candles stay until the next snapshot (no blank wipe).
    expect(service.data().candles).toHaveLength(1);

    candles$.next([ohlc(5_000), ohlc(6_000)]);
    vi.advanceTimersByTime(50);
    expect(service.data().loading).toBe(false);
    expect(service.data().interval).toBe('1h');
    expect(service.data().candles).toHaveLength(2);
  });

  it('resets coordinator when REST errors during initial load', () => {
    getOhlcSpy.mockReturnValue(throwError(() => new Error('rest failed')));
    const resetSpy = vi.spyOn(coordinator, 'reset');

    service.bind(params);
    vi.advanceTimersByTime(CENTER_SECTIONS_REST_FALLBACK_DELAY_MS);

    expect(getOhlcSpy).toHaveBeenCalled();
    expect(resetSpy).toHaveBeenCalled();
    expect(service.data().loading).toBe(false);
    expect(service.data().error).toBe(true);
  });
});
