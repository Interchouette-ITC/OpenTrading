// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it, vi } from 'vitest';
import { PriceCandleMode } from '../../types/center-chart.types';
import {
  commitPriceYScaleOnLoad,
  seriesBindClearsStickyAutoFit,
} from './price-y-scale';
import type { ChartScaleActionsService } from '../scale/chart-scale-actions.service';
import type { PriceChartInputs } from './price-chart.types';

function baseInputs(
  overrides: Partial<PriceChartInputs> = {},
): PriceChartInputs {
  return {
    symbol: 'BTCUSDT',
    exchangeId: 1,
    interval: '4h',
    sectionId: '0',
    candles: [],
    candleMode: PriceCandleMode.Candles,
    showMa: false,
    showTimeAxis: true,
    loading: false,
    autoFitOnInit: true,
    lastPrice: null,
    bidPrice: null,
    askPrice: null,
    ...overrides,
  };
}

describe('commitPriceYScaleOnLoad sticky autofit', () => {
  it('skips applyInitialYScale when autoFitApplied is already true', () => {
    const applyInitialYScale = vi.fn(() => ({
      applied: true,
      usedAuto: true,
    }));
    const markAutoFitApplied = vi.fn();
    commitPriceYScaleOnLoad({
      inputs: baseInputs(),
      dataMin: 1,
      dataMax: 2,
      autoFitApplied: true,
      getAdapter: () => ({}) as never,
      chartScaleActions: {
        applyInitialYScale,
      } as unknown as ChartScaleActionsService,
      markAutoFitApplied,
      setPending: vi.fn(),
    });
    expect(applyInitialYScale).not.toHaveBeenCalled();
    expect(markAutoFitApplied).not.toHaveBeenCalled();
  });

  it('re-runs applyInitialYScale after sticky flag is cleared', () => {
    const applyInitialYScale = vi.fn(() => ({
      applied: true,
      usedAuto: true,
    }));
    const markAutoFitApplied = vi.fn();
    const actions = {
      applyInitialYScale,
    } as unknown as ChartScaleActionsService;

    commitPriceYScaleOnLoad({
      inputs: baseInputs(),
      dataMin: 1,
      dataMax: 2,
      autoFitApplied: false,
      getAdapter: () => ({}) as never,
      chartScaleActions: actions,
      markAutoFitApplied,
      setPending: vi.fn(),
    });
    expect(applyInitialYScale).toHaveBeenCalledTimes(1);
    expect(markAutoFitApplied).toHaveBeenCalledTimes(1);

    commitPriceYScaleOnLoad({
      inputs: baseInputs({ interval: '1d' }),
      dataMin: 1,
      dataMax: 3,
      autoFitApplied: true,
      getAdapter: () => ({}) as never,
      chartScaleActions: actions,
      markAutoFitApplied,
      setPending: vi.fn(),
    });
    expect(applyInitialYScale).toHaveBeenCalledTimes(1);

    // Interval/mode bind must clear sticky so settle re-autofits.
    expect(
      seriesBindClearsStickyAutoFit(
        { interval: '4h', mode: PriceCandleMode.Candles },
        { interval: '1d', mode: PriceCandleMode.Candles },
      ),
    ).toBe(true);
    expect(
      seriesBindClearsStickyAutoFit(
        { interval: '4h', mode: PriceCandleMode.Candles },
        { interval: '4h', mode: PriceCandleMode.HeikinAshi },
      ),
    ).toBe(true);
    expect(
      seriesBindClearsStickyAutoFit(
        { interval: '4h', mode: PriceCandleMode.Candles },
        { interval: '4h', mode: PriceCandleMode.Candles },
      ),
    ).toBe(false);

    commitPriceYScaleOnLoad({
      inputs: baseInputs({ interval: '1d' }),
      dataMin: 1,
      dataMax: 3,
      autoFitApplied: false,
      getAdapter: () => ({}) as never,
      chartScaleActions: actions,
      markAutoFitApplied,
      setPending: vi.fn(),
    });
    expect(applyInitialYScale).toHaveBeenCalledTimes(2);
  });
});
