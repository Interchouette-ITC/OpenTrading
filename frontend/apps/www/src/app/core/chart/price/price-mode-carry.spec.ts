// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it, vi } from 'vitest';
import {
  capturePriceModeCarry,
  restorePriceModeCarry,
} from './price-mode-carry';
import type { IChartApi } from 'lightweight-charts';

function stubChart(opts: {
  logical: { from: number; to: number } | null;
  time: { from: number; to: number } | null;
}): {
  chart: IChartApi;
  setVisibleLogicalRange: ReturnType<typeof vi.fn>;
  setVisibleRange: ReturnType<typeof vi.fn>;
} {
  let logical = opts.logical;
  let time = opts.time;
  const setVisibleLogicalRange = vi.fn((next: { from: number; to: number }) => {
    logical = next;
  });
  const setVisibleRange = vi.fn((next: { from: number; to: number }) => {
    time = next;
  });
  const chart = {
    timeScale: () => ({
      getVisibleLogicalRange: () => logical,
      getVisibleRange: () => time,
      setVisibleLogicalRange,
      setVisibleRange,
    }),
  } as unknown as IChartApi;
  return { chart, setVisibleLogicalRange, setVisibleRange };
}

describe('price mode carry', () => {
  it('capturePriceModeCarry reads logical and time', () => {
    const { chart } = stubChart({
      logical: { from: 10, to: 40 },
      time: { from: 1_000, to: 2_000 },
    });
    expect(capturePriceModeCarry(chart)).toEqual({
      logical: { from: 10, to: 40 },
      time: { from: 1_000, to: 2_000 },
    });
  });

  it('restorePriceModeCarry applies time then logical', () => {
    const { chart, setVisibleLogicalRange, setVisibleRange } = stubChart({
      logical: { from: 0, to: 1 },
      time: { from: 0, to: 1 },
    });
    const applied = restorePriceModeCarry(chart, {
      logical: { from: 100, to: 210 },
      time: { from: 5_000, to: 6_000 },
    });
    expect(setVisibleRange).toHaveBeenCalledWith({
      from: 5_000,
      to: 6_000,
    });
    expect(setVisibleLogicalRange).toHaveBeenCalledWith({
      from: 100,
      to: 210,
    });
    expect(applied).toEqual({ from: 100, to: 210 });
  });

  it('restorePriceModeCarry still restores logical when time is missing', () => {
    const { chart, setVisibleLogicalRange, setVisibleRange } = stubChart({
      logical: { from: 0, to: 1 },
      time: null,
    });
    restorePriceModeCarry(chart, {
      logical: { from: 50, to: 80 },
      time: null,
    });
    expect(setVisibleRange).not.toHaveBeenCalled();
    expect(setVisibleLogicalRange).toHaveBeenCalledWith({
      from: 50,
      to: 80,
    });
  });
});
