// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it, vi } from 'vitest';
import {
  extendLogicalRangeForAddedBars,
  extendPaneTailIfAnchored,
} from './chart-logical-range.util';

describe('chart-logical-range.util', () => {
  it('extendLogicalRangeForAddedBars shifts to when anchored on previous tail', () => {
    const setVisibleLogicalRange = vi.fn();
    const chart = {
      timeScale: () => ({ setVisibleLogicalRange }),
    };

    const result = extendLogicalRangeForAddedBars(chart as never, 100, 102, {
      from: 50,
      to: 99,
    });

    expect(result.applied).toBe(true);
    expect(setVisibleLogicalRange).toHaveBeenCalledWith({ from: 52, to: 101 });
  });

  it('extendPaneTailIfAnchored shifts tail-anchored range on +1 bar', () => {
    const setVisibleLogicalRange = vi.fn();
    const getVisibleLogicalRange = vi.fn(() => ({ from: 400, to: 499 }));
    const chart = {
      timeScale: () => ({ setVisibleLogicalRange, getVisibleLogicalRange }),
    };

    const result = extendPaneTailIfAnchored(chart as never, 499, 500);

    expect(result.applied).toBe(true);
    expect(setVisibleLogicalRange).toHaveBeenCalledWith({ from: 401, to: 500 });
  });

  it('extendLogicalRangeForAddedBars is no-op when bar count unchanged', () => {
    const setVisibleLogicalRange = vi.fn();
    const chart = {
      timeScale: () => ({ setVisibleLogicalRange }),
    };

    const result = extendLogicalRangeForAddedBars(chart as never, 100, 100, {
      from: 50,
      to: 99,
    });

    expect(result.applied).toBe(false);
    expect(setVisibleLogicalRange).not.toHaveBeenCalled();
  });

  it('extendLogicalRangeForAddedBars is no-op when viewport is not anchored on tail', () => {
    const setVisibleLogicalRange = vi.fn();
    const chart = {
      timeScale: () => ({ setVisibleLogicalRange }),
    };

    const result = extendLogicalRangeForAddedBars(chart as never, 100, 102, {
      from: 50,
      to: 80,
    });

    expect(result.applied).toBe(false);
    expect(setVisibleLogicalRange).not.toHaveBeenCalled();
  });
});
