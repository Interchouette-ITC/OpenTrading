// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  clampSpanToActionWindow,
  resolveActionBarSpan,
  resolveVisibleBarBounds,
} from './pattern-action-window.util';

describe('pattern-action-window', () => {
  const candles = Array.from({ length: 100 }, (_, index) => ({
    open_time: index * 3_600_000,
    open: 60_000,
    high: 60_500,
    low: 59_500,
    close: 60_000,
    volume: 1,
  }));

  it('resolves action span on the right 60% of the visible window', () => {
    const action = resolveActionBarSpan(candles, {
      barOffset: 0,
      barCount: 100,
    });
    expect(action.start).toBe(39);
    expect(action.end).toBe(99);
  });

  it('clamps old spans onto the action window', () => {
    const action = resolveActionBarSpan(candles, {
      barOffset: 0,
      barCount: 100,
    });
    const clamped = clampSpanToActionWindow({ start: 0, end: 99 }, action);
    expect(clamped.start).toBe(39);
    expect(clamped.end).toBe(99);
  });

  it('respects bar offset when resolving visible bounds', () => {
    const offsetCandles = Array.from({ length: 500 }, (_, index) => ({
      open_time: index * 3_600_000,
      open: 60_000,
      high: 60_500,
      low: 59_500,
      close: 60_000,
      volume: 1,
    }));
    const visible = resolveVisibleBarBounds(offsetCandles, {
      barOffset: 400,
      barCount: 80,
    });
    expect(visible.start).toBe(400);
    expect(visible.end).toBe(479);
  });

  it('uses lastCandleIndex instead of barCount whitespace when candles grew', () => {
    const grownCandles = Array.from({ length: 150 }, (_, index) => ({
      open_time: index * 3_600_000,
      open: 60_000,
      high: 60_500,
      low: 59_500,
      close: 60_000,
      volume: 1,
    }));
    const visible = resolveVisibleBarBounds(grownCandles, {
      barOffset: 0,
      barCount: 115,
      lastCandleIndex: 99,
    });
    expect(visible.end).toBe(99);
  });
});
