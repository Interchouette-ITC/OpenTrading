// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * @vitest-environment jsdom
 */

import { TestBed } from '@angular/core/testing';
import {
  BrowserTestingModule,
  platformBrowserTesting,
} from '@angular/platform-browser/testing';
import {
  beforeAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import type { OhlcCandle } from '../load/chart.service';
import {
  ChartScaleActionsService,
  type ChartScaleAdapter,
} from './chart-scale-actions.service';
import { ChartPriceScalePersistenceService } from './chart-price-scale-persistence.service';
import { getVolumeChartMinMaxInRange } from './chart-scale-range.util';

function candle(openTime: number, volume: number): OhlcCandle {
  return {
    open_time: openTime,
    open: 1,
    high: 2,
    low: 0.5,
    close: 1.5,
    volume,
  };
}

function createAdapter(
  getVisibleRange: () => { from: number; to: number } | null,
  getDataMinMaxInTimeRange: () => { min: number; max: number },
  getFullDataMinMax: () => { min: number; max: number } = () => ({
    min: 0,
    max: 500,
  }),
): {
  adapter: ChartScaleAdapter;
  priceScaleSetVisibleRange: ReturnType<typeof vi.fn>;
} {
  const priceScaleSetVisibleRange = vi.fn();
  const adapter: ChartScaleAdapter = {
    getChart: () =>
      ({
        timeScale: () => ({ getVisibleRange }),
      }) as never,
    getMainSeries: () =>
      ({
        priceScale: () => ({ setVisibleRange: priceScaleSetVisibleRange }),
      }) as never,
    getChartKey: () => 'volume',
    getSymbol: () => 'BTCUSDT',
    getExchangeId: () => 1,
    getFullDataMinMax,
    getDataMinMaxInTimeRange,
    setVisibleRange: (from, to) => {
      priceScaleSetVisibleRange({ from, to });
    },
  };
  return { adapter, priceScaleSetVisibleRange };
}

describe('ChartScaleActionsService', () => {
  let service: ChartScaleActionsService;
  let getSavedRange: ReturnType<typeof vi.fn>;
  let clearSavedRange: ReturnType<typeof vi.fn>;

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
    getSavedRange = vi.fn(() => null);
    clearSavedRange = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        ChartScaleActionsService,
        {
          provide: ChartPriceScalePersistenceService,
          useValue: {
            getSavedRange,
            saveRange: vi.fn(),
            clearSavedRange,
          },
        },
      ],
    });
    service = TestBed.inject(ChartScaleActionsService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  describe('Auto fit (menu action)', () => {
    it('returns false when visible time range is missing', () => {
      const { adapter, priceScaleSetVisibleRange } = createAdapter(
        () => null,
        () => ({ min: 0, max: 100 }),
      );

      expect(service.applyAutoIfReady(adapter)).toBe(false);
      expect(priceScaleSetVisibleRange).not.toHaveBeenCalled();
    });

    it('fits Y to visible data when time range exists', () => {
      const { adapter, priceScaleSetVisibleRange } = createAdapter(
        () => ({ from: 1_700_000_000, to: 1_700_001_000 }),
        () => ({ min: 0, max: 250 }),
      );

      expect(service.applyAutoIfReady(adapter)).toBe(true);
      expect(priceScaleSetVisibleRange).toHaveBeenCalledWith({
        from: 0,
        to: 250,
      });
    });

    it('falls back to full data when visible window has no spread', () => {
      const { adapter, priceScaleSetVisibleRange } = createAdapter(
        () => ({ from: 1_700_000_000, to: 1_700_001_000 }),
        () => ({ min: 0, max: 0 }),
      );

      expect(service.applyAutoIfReady(adapter)).toBe(true);
      expect(priceScaleSetVisibleRange).toHaveBeenCalledWith({
        from: 0,
        to: 500,
      });
    });

    it('returns false when visible and full data have no spread', () => {
      const { adapter, priceScaleSetVisibleRange } = createAdapter(
        () => ({ from: 1_700_000_000, to: 1_700_001_000 }),
        () => ({ min: 0, max: 0 }),
        () => ({ min: 0, max: 0 }),
      );

      expect(service.applyAutoIfReady(adapter)).toBe(false);
      expect(priceScaleSetVisibleRange).not.toHaveBeenCalled();
    });
  });

  describe('Reset price scale (menu action)', () => {
    it('clears saved range and sets Y to full data min/max', () => {
      const { adapter, priceScaleSetVisibleRange } = createAdapter(
        () => ({ from: 1_700_000_000, to: 1_700_001_000 }),
        () => ({ min: 0, max: 0 }),
        () => ({ min: 0, max: 900 }),
      );

      service.applyReset(adapter);

      expect(clearSavedRange).toHaveBeenCalledWith(
        'volume',
        'BTCUSDT',
        1,
        undefined,
      );
      expect(priceScaleSetVisibleRange).toHaveBeenCalledWith({
        from: 0,
        to: 900,
      });
    });
  });

  describe('applyInitialYScale', () => {
    it('uses auto-fit when time range is ready', () => {
      const { adapter, priceScaleSetVisibleRange } = createAdapter(
        () => ({ from: 1_700_000_000, to: 1_700_001_000 }),
        () => ({ min: 0, max: 250 }),
      );

      expect(
        service.applyInitialYScale(adapter, {
          autoFitOnInit: true,
          dataMin: 0,
          dataMax: 900,
        }),
      ).toEqual({ applied: true, usedAuto: true });
      expect(priceScaleSetVisibleRange).toHaveBeenCalledWith({
        from: 0,
        to: 250,
      });
    });

    it('falls back to full data range when auto-fit is not ready', () => {
      const { adapter, priceScaleSetVisibleRange } = createAdapter(
        () => null,
        () => ({ min: 0, max: 0 }),
      );

      expect(
        service.applyInitialYScale(adapter, {
          autoFitOnInit: true,
          dataMin: 0,
          dataMax: 4_821,
        }),
      ).toEqual({ applied: true, usedAuto: false });
      expect(priceScaleSetVisibleRange).toHaveBeenCalledWith({
        from: 0,
        to: 4_821,
      });
    });

    it('never reads saved Y when autoFitOnInit even if persistence has a range', () => {
      getSavedRange.mockReturnValue({ from: 10, to: 40 });
      const { adapter, priceScaleSetVisibleRange } = createAdapter(
        () => null,
        () => ({ min: 0, max: 0 }),
      );

      expect(
        service.applyInitialYScale(adapter, {
          autoFitOnInit: true,
          dataMin: 0,
          dataMax: 4_821,
        }),
      ).toEqual({ applied: true, usedAuto: false });
      expect(getSavedRange).not.toHaveBeenCalled();
      expect(priceScaleSetVisibleRange).toHaveBeenCalledWith({
        from: 0,
        to: 4_821,
      });
      expect(priceScaleSetVisibleRange).not.toHaveBeenCalledWith({
        from: 10,
        to: 40,
      });
    });

    it('uses persisted Y-range when localStorage has a saved zoom', () => {
      getSavedRange.mockReturnValue({ from: 10, to: 40 });
      const { adapter, priceScaleSetVisibleRange } = createAdapter(
        () => null,
        () => ({ min: 0, max: 0 }),
      );

      service.applyInitialYScale(adapter, {
        autoFitOnInit: false,
        dataMin: 0,
        dataMax: 4_821,
      });
      expect(priceScaleSetVisibleRange).toHaveBeenCalledWith({
        from: 10,
        to: 40,
      });
    });

    it('applies saved full range when autoFitOnInit is false', () => {
      const { adapter, priceScaleSetVisibleRange } = createAdapter(
        () => null,
        () => ({ min: 0, max: 0 }),
      );

      service.applyInitialYScale(adapter, {
        autoFitOnInit: false,
        dataMin: 0,
        dataMax: 900,
      });
      expect(priceScaleSetVisibleRange).toHaveBeenCalledWith({
        from: 0,
        to: 900,
      });
    });
  });

  describe('volume min/max before candles are committed', () => {
    it('returns zero min/max for empty candles', () => {
      expect(getVolumeChartMinMaxInRange([], 0, 0)).toEqual({
        min: 0,
        max: 0,
      });
    });

    it('returns committed candle max after data is available', () => {
      const committed = [candle(60_000, 500), candle(120_000, 1_200)];
      expect(
        getVolumeChartMinMaxInRange(committed, 0, committed.length - 1),
      ).toEqual({ min: 0, max: 1_200 });
    });
  });
});
