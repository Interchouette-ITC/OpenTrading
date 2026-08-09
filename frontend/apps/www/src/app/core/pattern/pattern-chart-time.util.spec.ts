// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  resolvePatternBarIndex,
  resolvePatternChartTime,
} from './pattern-chart-time.util';
import type { OhlcCandle } from '../chart/load/chart.service';

const BASE_MS = 1_735_689_600_000;
const FOUR_H_MS = 4 * 60 * 60 * 1000;

function candleAt(index: number): OhlcCandle {
  return {
    open_time: BASE_MS + index * FOUR_H_MS,
    open: 90_000,
    high: 91_000,
    low: 89_000,
    close: 90_500,
    volume: 100,
  };
}

function makeCandles(count: number): OhlcCandle[] {
  return Array.from({ length: count }, (_, index) => candleAt(index));
}

describe('resolvePatternChartTime', () => {
  it('maps integer bar indices onto visible candles with offset', () => {
    const candles = makeCandles(500);
    const viewport = { barOffset: 400, barCount: 80 };
    const first = resolvePatternChartTime(0, candles, undefined, viewport);
    const last = resolvePatternChartTime(79, candles, undefined, viewport);
    expect(first).toBe(Math.floor((BASE_MS + 400 * FOUR_H_MS) / 1000));
    expect(last).toBe(Math.floor((BASE_MS + 479 * FOUR_H_MS) / 1000));
  });

  it('resolvePatternBarIndex applies visible offset', () => {
    const candles = makeCandles(500);
    expect(resolvePatternBarIndex(24, candles, { barOffset: 400 })).toBe(424);
    expect(resolvePatternBarIndex(25, candles, { barOffset: 400 })).toBe(425);
  });

  it('resolvePatternBarIndex clamps to visible window not full series', () => {
    const candles = makeCandles(500);
    const viewport = { barOffset: 400, barCount: 80 };
    expect(resolvePatternBarIndex(120, candles, viewport)).toBe(479);
    expect(resolvePatternBarIndex(999, candles, viewport)).toBe(479);
  });

  it('resolvePatternBarIndex clamps to loaded candles when viewport extends past series', () => {
    const candles = makeCandles(50);
    const viewport = { barOffset: 400, barCount: 50 };
    expect(resolvePatternBarIndex(0, candles, viewport)).toBe(49);
  });

  it('resolvePatternBarIndex maps vision indices without candles', () => {
    expect(
      resolvePatternBarIndex(20, [], { barOffset: 0, barCount: 100 }),
    ).toBe(20);
    expect(
      resolvePatternBarIndex(60, [], { barOffset: 0, barCount: 100 }),
    ).toBe(60);
  });

  it('remaps out-of-range unix timestamps using pattern span', () => {
    const candles = makeCandles(100);
    const span = { startTime: 1_624_514_400, endTime: 1_625_119_200 };
    const viewport = { barOffset: 10, barCount: 50 };
    const from = resolvePatternChartTime(
      1_624_514_400,
      candles,
      span,
      viewport,
    );
    const to = resolvePatternChartTime(1_625_119_200, candles, span, viewport);
    expect(from).toBe(Math.floor((BASE_MS + 10 * FOUR_H_MS) / 1000));
    expect(to).toBe(Math.floor((BASE_MS + 59 * FOUR_H_MS) / 1000));
  });

  it('keeps in-range unix timestamps unchanged', () => {
    const candles = makeCandles(10);
    const midSec = Math.floor((BASE_MS + 4 * FOUR_H_MS) / 1000);
    expect(resolvePatternChartTime(midSec, candles)).toBe(midSec);
  });
});
