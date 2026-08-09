// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * @vitest-environment jsdom
 */

import {
  beforeAll,
  afterEach,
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
import { PriceChartService, type PriceChartInputs } from '.';
import { ChartTimeScaleSyncService } from '../sync/chart-time-scale-sync.service';
import { ChartLoadCoordinatorService } from '../load/chart-load-coordinator.service';
import { ChartScaleActionsService } from '../scale/chart-scale-actions.service';
import { ChartPriceScalePersistenceService } from '../scale/chart-price-scale-persistence.service';
import { ChartCoreService } from '../load/chart-core.service';
import { ChartThemeService } from '../load/chart-theme.service';
import { LocalStorageService } from '../../shell/local-storage.service';
import { PriceCandleMode } from '../../types/center-chart.types';
import type { OhlcCandle } from '../load/chart.service';
import { applyIncrementalPriceCandleUpdate } from './price-series-apply';

function candle(openTime: number, close = 1.5): OhlcCandle {
  return {
    open_time: openTime,
    open: 1,
    high: 2,
    low: 0.5,
    close,
    volume: 10,
  };
}

describe('PriceChartService incremental live sync', () => {
  let service: PriceChartService;
  let runWithoutSpy: ReturnType<typeof vi.fn>;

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
    runWithoutSpy = vi.fn((fn: () => void) => fn());
    TestBed.configureTestingModule({
      providers: [
        PriceChartService,
        {
          provide: ChartTimeScaleSyncService,
          useValue: {
            register: vi.fn(),
            getCurrentLiveTickId: vi.fn(() => 1),
            notifyLiveDataApplied: vi.fn(),
            runWithoutRangePropagation: runWithoutSpy,
            isPaused: () => false,
            applyPendingViewportCarryToPane: vi.fn(),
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
            applyInitialYScale: vi.fn(),
            applyAutoIfReady: vi.fn(() => false),
          },
        },
        {
          provide: ChartPriceScalePersistenceService,
          useValue: { loadRange: vi.fn(), saveRange: vi.fn() },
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
          useValue: { getItem: vi.fn(), setItem: vi.fn() },
        },
      ],
    });
    service = TestBed.inject(PriceChartService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('wraps incremental candle updates in runWithoutRangePropagation', () => {
    const prev = [candle(1_000), candle(2_000)];
    const next = [candle(1_000), candle(2_000, 2.5)];
    const inputs: PriceChartInputs = {
      symbol: 'BTCUSDT',
      exchangeId: 1,
      interval: '1m',
      candles: next,
      lastPrice: 2.5,
      bidPrice: null,
      askPrice: null,
      loading: false,
      candleMode: PriceCandleMode.Candles,
      showMa: false,
      sectionId: '0',
      autoFitOnInit: false,
      showTimeAxis: true,
    };

    const updateSpy = vi.fn();
    const setDataSpy = vi.fn();
    const internal = service as unknown as {
      chart: object;
      priceRefs: {
        candlestickSeries: {
          data: () => unknown[];
          update: ReturnType<typeof vi.fn>;
          setData: ReturnType<typeof vi.fn>;
          applyOptions: ReturnType<typeof vi.fn>;
        };
      };
      lastCandles: OhlcCandle[];
      lastSeriesBaseKey: string;
      lastSeriesKey: string;
      applySeriesIfNeeded: (
        container: HTMLElement | null,
        inputs: PriceChartInputs,
      ) => void;
    };

    internal.chart = {
      timeScale: () => ({
        subscribeVisibleLogicalRangeChange: vi.fn(() => vi.fn()),
        getVisibleLogicalRange: vi.fn(() => null),
      }),
    };
    internal.priceRefs = {
      candlestickSeries: {
        data: () => [{ time: 1 }, { time: 2 }],
        update: updateSpy,
        setData: setDataSpy,
        applyOptions: vi.fn(),
      },
    };
    internal.lastCandles = prev;
    internal.lastSeriesBaseKey = 'BTCUSDT:1:1m:candles:false';
    internal.lastSeriesKey = '';

    internal.applySeriesIfNeeded(null, inputs);

    expect(runWithoutSpy).toHaveBeenCalledTimes(1);
    expect(updateSpy).toHaveBeenCalledTimes(1);
    expect(setDataSpy).not.toHaveBeenCalled();
    expect(internal.lastCandles).toEqual(next);
  });

  it('uses full setData when rolling-window head shifts at fixed capacity', () => {
    const prev = [candle(1_000), candle(2_000), candle(3_000)];
    const next = [candle(4_000), candle(2_000), candle(3_000)];
    const inputs: PriceChartInputs = {
      symbol: 'BTCUSDT',
      exchangeId: 1,
      interval: '1m',
      candles: next,
      lastPrice: 2.5,
      bidPrice: null,
      askPrice: null,
      loading: false,
      candleMode: PriceCandleMode.Candles,
      showMa: false,
      sectionId: '0',
      autoFitOnInit: false,
      showTimeAxis: true,
    };

    const updateSpy = vi.fn();
    const setDataSpy = vi.fn();
    const internal = service as unknown as {
      chart: object;
      priceRefs: {
        candlestickSeries: {
          data: () => unknown[];
          update: ReturnType<typeof vi.fn>;
          setData: ReturnType<typeof vi.fn>;
          applyOptions: ReturnType<typeof vi.fn>;
        };
      };
      lastCandles: OhlcCandle[];
      lastSeriesBaseKey: string;
      lastSeriesKey: string;
      applySeriesIfNeeded: (
        container: HTMLElement | null,
        inputs: PriceChartInputs,
      ) => void;
    };

    internal.chart = {
      timeScale: () => ({
        subscribeVisibleLogicalRangeChange: vi.fn(() => vi.fn()),
        getVisibleLogicalRange: vi.fn(() => null),
      }),
      applyOptions: vi.fn(),
    };
    internal.priceRefs = {
      candlestickSeries: {
        data: () => [{ time: 1 }, { time: 2 }, { time: 3 }],
        update: updateSpy,
        setData: setDataSpy,
        applyOptions: vi.fn(),
      },
    };
    internal.lastCandles = prev;
    internal.lastSeriesBaseKey = 'BTCUSDT:1:1m:candles:false';
    internal.lastSeriesKey = '';

    internal.applySeriesIfNeeded(null, inputs);

    expect(updateSpy).not.toHaveBeenCalled();
    expect(setDataSpy).toHaveBeenCalled();
    expect(runWithoutSpy).toHaveBeenCalled();
    expect(internal.lastCandles).toEqual(next);
  });

  it('updateQuotes does not advance lastCandles before applySeriesIfNeeded', () => {
    const prev = [candle(1_000), candle(2_000)];
    const next = [candle(3_000), candle(2_000)];
    const inputs: PriceChartInputs = {
      symbol: 'BTCUSDT',
      exchangeId: 1,
      interval: '1m',
      candles: next,
      lastPrice: 2.5,
      bidPrice: null,
      askPrice: null,
      loading: false,
      candleMode: PriceCandleMode.Candles,
      showMa: false,
      sectionId: '0',
      autoFitOnInit: false,
      showTimeAxis: true,
    };

    const updateSpy = vi.fn();
    const setDataSpy = vi.fn();
    const internal = service as unknown as {
      chart: object;
      priceRefs: {
        candlestickSeries: {
          data: () => unknown[];
          update: ReturnType<typeof vi.fn>;
          setData: ReturnType<typeof vi.fn>;
          applyOptions: ReturnType<typeof vi.fn>;
          createPriceLine?: ReturnType<typeof vi.fn>;
          removePriceLine?: ReturnType<typeof vi.fn>;
        };
      };
      lastCandles: OhlcCandle[];
      lastSeriesBaseKey: string;
      lastSeriesKey: string;
      lastQuoteKey: string;
      applySeriesIfNeeded: (
        container: HTMLElement | null,
        inputs: PriceChartInputs,
      ) => void;
    };

    internal.chart = {
      timeScale: () => ({
        subscribeVisibleLogicalRangeChange: vi.fn(() => vi.fn()),
        getVisibleLogicalRange: vi.fn(() => null),
      }),
      applyOptions: vi.fn(),
    };
    internal.priceRefs = {
      candlestickSeries: {
        data: () => [{ time: 1 }, { time: 2 }],
        update: updateSpy,
        setData: setDataSpy,
        applyOptions: vi.fn(),
        createPriceLine: vi.fn(() => ({})),
        removePriceLine: vi.fn(),
      },
    };
    internal.lastCandles = prev;
    internal.lastSeriesBaseKey = 'BTCUSDT:1:1m:candles:false';
    internal.lastSeriesKey = 'applied';
    internal.lastQuoteKey = '2.5::';

    service.updateQuotes({
      candles: next,
      lastPrice: 2.5,
      bidPrice: null,
      askPrice: null,
    });
    expect(internal.lastCandles).toEqual(prev);

    internal.applySeriesIfNeeded(null, inputs);
    expect(updateSpy).not.toHaveBeenCalled();
    expect(setDataSpy).toHaveBeenCalled();
  });

  it('incremental candle update updates last bar and resizes', () => {
    const next = [candle(1_000), candle(2_000, 2.5)];
    const resizeSpy = vi.fn();
    const updateSpy = vi.fn();

    const host = {
      chart: {},
      priceRefs: {
        candlestickSeries: {
          update: updateSpy,
        },
        mainSeries: {},
      },
      resize: resizeSpy,
    };

    const container = document.createElement('div');
    const applied = applyIncrementalPriceCandleUpdate(
      host as never,
      next,
      PriceCandleMode.Candles,
      container,
    );

    expect(applied).toBe(true);
    expect(updateSpy).toHaveBeenCalledTimes(1);
    expect(resizeSpy).toHaveBeenCalledWith(container);
  });
});
