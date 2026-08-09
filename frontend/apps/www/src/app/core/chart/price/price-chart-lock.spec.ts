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
import type { IChartApi, ISeriesApi } from 'lightweight-charts';
import { PriceChartService } from '.';
import { ChartTimeScaleSyncService } from '../sync/chart-time-scale-sync.service';
import { ChartLoadCoordinatorService } from '../load/chart-load-coordinator.service';
import {
  ChartScaleActionsService,
  type ChartScaleAdapter,
} from '../scale/chart-scale-actions.service';
import { ChartPriceScalePersistenceService } from '../scale/chart-price-scale-persistence.service';
import { ChartCoreService } from '../load/chart-core.service';
import { ChartThemeService } from '../load/chart-theme.service';
import { LocalStorageService } from '../../shell/local-storage.service';
import type { PriceRecipeRefs } from '../recipes';
import { PriceCandleMode } from '../../types/center-chart.types';
import type { OhlcCandle } from '../load/chart.service';
import type { PriceYLock } from './price-y-lock';
import type { PriceChartInputs } from './price-chart.types';

interface MockChartState {
  priceFrom: number;
  priceTo: number;
  logicalFrom: number;
  logicalTo: number;
}

function seedCandles(service: PriceChartService): void {
  const candles: OhlcCandle[] = [
    {
      open_time: 1_000,
      open: 1,
      high: 500,
      low: 0,
      close: 250,
      volume: 10,
    },
  ];
  asHarness(service).lastCandles = candles;
  asHarness(service).candleMode = PriceCandleMode.Candles;
}

interface LockServiceHarness {
  chart: IChartApi | null;
  priceRefs: PriceRecipeRefs | null;
  symbol: string | null;
  exchangeId: number | null;
  interval: string;
  lastCandles: OhlcCandle[];
  candleMode: PriceCandleMode;
  yLock: PriceYLock;
  applyLockedRatio: () => void;
}

function asHarness(service: PriceChartService): LockServiceHarness {
  return service as unknown as LockServiceHarness;
}

function attachMockChart(
  service: PriceChartService,
  state: MockChartState,
): { setVisibleRange: ReturnType<typeof vi.fn> } {
  const setVisibleRange = vi.fn((range: { from: number; to: number }) => {
    state.priceFrom = range.from;
    state.priceTo = range.to;
  });
  const series = {
    priceScale: () => ({
      getVisibleRange: () => ({ from: state.priceFrom, to: state.priceTo }),
      setVisibleRange,
      applyOptions: vi.fn(),
    }),
  } as unknown as ISeriesApi<'Candlestick'>;

  const chart = {
    timeScale: () => ({
      getVisibleLogicalRange: () => ({
        from: state.logicalFrom,
        to: state.logicalTo,
      }),
      subscribeVisibleLogicalRangeChange: vi.fn(() => vi.fn()),
    }),
  } as unknown as IChartApi;

  const harness = asHarness(service);
  harness.chart = chart;
  harness.priceRefs = { candlestickSeries: series, mainSeries: series };
  harness.symbol = 'BTCUSDT';
  harness.exchangeId = 1;
  harness.interval = '1h';
  return { setVisibleRange };
}

describe('PriceChartService lock price / bar ratio', () => {
  let service: PriceChartService;
  let applyAuto: ReturnType<typeof vi.fn>;
  let applyReset: ReturnType<typeof vi.fn>;
  let localStorageGet: ReturnType<typeof vi.fn>;
  let localStorageSet: ReturnType<typeof vi.fn>;
  let localStorageRemove: ReturnType<typeof vi.fn>;
  let lockStorage: Map<string, unknown>;
  let chartState: MockChartState;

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
    chartState = {
      priceFrom: 100,
      priceTo: 200,
      logicalFrom: 0,
      logicalTo: 50,
    };
    applyAuto = vi.fn((adapter: ChartScaleAdapter) => {
      adapter.setVisibleRange(10, 20);
    });
    applyReset = vi.fn((adapter: ChartScaleAdapter) => {
      adapter.setVisibleRange(0, 500);
    });
    lockStorage = new Map();
    localStorageGet = vi.fn((key: string, defaultValue: unknown) =>
      lockStorage.has(key) ? lockStorage.get(key) : defaultValue,
    );
    localStorageSet = vi.fn((key: string, value: unknown) => {
      lockStorage.set(key, value);
    });
    localStorageRemove = vi.fn((key: string) => {
      lockStorage.delete(key);
    });

    vi.stubGlobal(
      'requestAnimationFrame',
      (callback: FrameRequestCallback): number => {
        callback(0);
        return 1;
      },
    );

    TestBed.configureTestingModule({
      providers: [
        PriceChartService,
        {
          provide: ChartTimeScaleSyncService,
          useValue: {
            register: vi.fn(),
            getCurrentLiveTickId: vi.fn(() => 0),
            notifyLiveDataApplied: vi.fn(),
            runWithoutRangePropagation: vi.fn((fn: () => void) => fn()),
            isPaused: () => false,
          },
        },
        {
          provide: ChartLoadCoordinatorService,
          useValue: {
            isInitialLoadActive: () => false,
            notifyPaneReady: vi.fn(),
            registerPolicyYRefresh: vi.fn(() => vi.fn()),
          },
        },
        {
          provide: ChartScaleActionsService,
          useValue: {
            applyAuto,
            applyReset,
            applyInitialYScale: vi.fn(),
            applyAutoIfReady: vi.fn(() => false),
          },
        },
        {
          provide: ChartPriceScalePersistenceService,
          useValue: {
            getSavedRange: vi.fn(() => null),
            saveRange: vi.fn(),
            clearSavedRange: vi.fn(),
          },
        },
        {
          provide: ChartCoreService,
          useValue: { createChart: vi.fn(() => null) },
        },
        {
          provide: ChartThemeService,
          useValue: {
            chartColors: () => ({ axisLabel: '#fff' }),
            registerRefresher: vi.fn(() => vi.fn()),
          },
        },
        {
          provide: LocalStorageService,
          useValue: {
            get: localStorageGet,
            set: localStorageSet,
            remove: localStorageRemove,
          },
        },
      ],
    });
    service = TestBed.inject(PriceChartService);
    attachMockChart(service, chartState);
    seedCandles(service);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
  });

  function harness(): LockServiceHarness {
    return asHarness(service);
  }

  describe('lock / unlock', () => {
    it('lock captures price per bar ratio from current chart', () => {
      service.onToggleLockPriceBarRatio();

      expect(service.getPriceScaleLocked()).toBe(true);
      expect(harness().yLock.lockedPriceRangePerBar).toBe(2);
      expect(harness().yLock.lockedLastAppliedBarSpan).toBe(50);
      expect(localStorageSet).toHaveBeenCalledWith(
        expect.stringContaining('open-trading.chart.price-scale-lock'),
        { locked: true, priceRangePerBar: 2 },
      );
    });

    it('unlock clears lock state and does not rewrite Y', () => {
      const { setVisibleRange } = attachMockChart(service, chartState);
      service.onToggleLockPriceBarRatio();
      setVisibleRange.mockClear();

      service.onToggleLockPriceBarRatio();

      expect(service.getPriceScaleLocked()).toBe(false);
      expect(harness().yLock.lockedPriceRangePerBar).toBeNull();
      expect(harness().yLock.lockedLastAppliedBarSpan).toBeNull();
      expect(setVisibleRange).not.toHaveBeenCalled();
      expect(localStorageRemove).toHaveBeenCalled();
    });
  });

  describe('zoom while locked', () => {
    it('does not touch Y on pan (same visible bar count)', () => {
      service.onToggleLockPriceBarRatio();
      const { setVisibleRange } = attachMockChart(service, chartState);
      setVisibleRange.mockClear();

      chartState.logicalFrom = 10;
      chartState.logicalTo = 60;
      harness().applyLockedRatio();

      expect(setVisibleRange).not.toHaveBeenCalled();
    });

    it('rescales Y when visible bar count changes', () => {
      service.onToggleLockPriceBarRatio();
      const { setVisibleRange } = attachMockChart(service, chartState);
      setVisibleRange.mockClear();

      chartState.logicalFrom = 0;
      chartState.logicalTo = 25;
      harness().applyLockedRatio();

      expect(setVisibleRange).toHaveBeenCalledWith({ from: 125, to: 175 });
      expect(harness().yLock.lockedLastAppliedBarSpan).toBe(25);
    });
  });

  describe('Auto fit while locked', () => {
    it('runs auto fit and re-captures ratio so zoom uses new Y', () => {
      service.onToggleLockPriceBarRatio();
      expect(harness().yLock.lockedPriceRangePerBar).toBe(2);

      service.onAutoFitPriceScale([]);

      expect(applyAuto).toHaveBeenCalled();
      expect(chartState.priceFrom).toBe(10);
      expect(chartState.priceTo).toBe(20);
      expect(harness().yLock.lockedPriceRangePerBar).toBe(0.2);
      expect(harness().yLock.lockedLastAppliedBarSpan).toBe(50);

      const { setVisibleRange } = attachMockChart(service, chartState);
      setVisibleRange.mockClear();
      chartState.logicalFrom = 0;
      chartState.logicalTo = 25;
      harness().applyLockedRatio();

      expect(setVisibleRange).toHaveBeenCalledWith({ from: 12.5, to: 17.5 });
    });
  });

  describe('Reset price scale while locked', () => {
    it('runs reset and re-captures ratio so zoom uses new Y', () => {
      service.onToggleLockPriceBarRatio();

      service.onResetPriceScale();

      expect(applyReset).toHaveBeenCalled();
      expect(chartState.priceFrom).toBe(0);
      expect(chartState.priceTo).toBe(500);
      expect(harness().yLock.lockedPriceRangePerBar).toBe(10);
      expect(harness().yLock.lockedLastAppliedBarSpan).toBe(50);

      const { setVisibleRange } = attachMockChart(service, chartState);
      setVisibleRange.mockClear();
      chartState.logicalFrom = 0;
      chartState.logicalTo = 25;
      harness().applyLockedRatio();

      expect(setVisibleRange).toHaveBeenCalledWith({ from: 125, to: 375 });
    });
  });

  describe('regression: lock then auto fit then zoom', () => {
    it('does not use stale pre-auto-fit ratio on zoom', () => {
      service.onToggleLockPriceBarRatio();
      const staleRatio = harness().yLock.lockedPriceRangePerBar;
      expect(staleRatio).toBe(2);

      service.onAutoFitPriceScale([]);
      expect(harness().yLock.lockedPriceRangePerBar).not.toBe(staleRatio);
      expect(harness().yLock.lockedPriceRangePerBar).toBe(0.2);

      const { setVisibleRange } = attachMockChart(service, chartState);
      setVisibleRange.mockClear();
      chartState.logicalFrom = 0;
      chartState.logicalTo = 25;
      harness().applyLockedRatio();

      expect(setVisibleRange).not.toHaveBeenCalledWith({ from: -40, to: 70 });
      expect(setVisibleRange).toHaveBeenCalledWith({ from: 12.5, to: 17.5 });
    });
  });

  describe('interval change without destroy', () => {
    function identityInputs(interval: string): PriceChartInputs {
      return {
        symbol: 'BTCUSDT',
        exchangeId: 1,
        interval,
        candles: [],
        lastPrice: null,
        bidPrice: null,
        askPrice: null,
        loading: true,
        candleMode: PriceCandleMode.Candles,
        showMa: false,
        sectionId: '0',
        autoFitOnInit: true,
        showTimeAxis: true,
      };
    }

    it('calls loadLockState and unlocks when new interval has no saved lock', () => {
      service.onToggleLockPriceBarRatio();
      expect(service.getPriceScaleLocked()).toBe(true);
      const loadSpy = vi.spyOn(harness().yLock, 'loadLockState');

      service.update(document.createElement('div'), identityInputs('4h'));

      expect(loadSpy).toHaveBeenCalled();
      expect(harness().interval).toBe('4h');
      expect(service.getPriceScaleLocked()).toBe(false);
      expect(harness().yLock.lockedPriceRangePerBar).toBeNull();
    });

    it('loads saved ratio for the destination interval key', () => {
      service.onToggleLockPriceBarRatio();
      expect(service.getPriceScaleLocked()).toBe(true);

      lockStorage.set(
        'open-trading.chart.price-scale-lock:price:BTCUSDT:1:4h',
        {
          locked: true,
          priceRangePerBar: 7.5,
        },
      );

      service.update(document.createElement('div'), identityInputs('4h'));

      expect(service.getPriceScaleLocked()).toBe(true);
      expect(harness().yLock.lockedPriceRangePerBar).toBe(7.5);
    });
  });
});
