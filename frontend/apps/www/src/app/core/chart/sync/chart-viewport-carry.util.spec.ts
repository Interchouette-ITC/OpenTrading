// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import { CHART_RIGHT_OFFSET_BARS } from '../../constants/chart.constants';
import {
  buildLiveEdgeLogicalRange,
  buildViewportCarry,
  computeRightOffsetBars,
  isLogicalRangeAtLiveEdge,
  resolveViewportCarryTarget,
} from './chart-viewport-carry.util';

describe('chart-viewport-carry.util', () => {
  it('computeRightOffsetBars floors at the configured minimum', () => {
    expect(
      computeRightOffsetBars(
        { from: 90, to: 99 },
        100,
        CHART_RIGHT_OFFSET_BARS,
      ),
    ).toBe(CHART_RIGHT_OFFSET_BARS);
    expect(computeRightOffsetBars({ from: 90, to: 99 }, 100, 0)).toBe(0);
    expect(
      computeRightOffsetBars(
        { from: 90, to: 110 },
        100,
        CHART_RIGHT_OFFSET_BARS,
      ),
    ).toBe(11);
  });

  it('isLogicalRangeAtLiveEdge detects near-tail and past-tail ranges', () => {
    expect(isLogicalRangeAtLiveEdge({ from: 50, to: 99 }, 100)).toBe(true);
    expect(isLogicalRangeAtLiveEdge({ from: 50, to: 105 }, 100)).toBe(true);
    expect(isLogicalRangeAtLiveEdge({ from: 10, to: 40 }, 100)).toBe(false);
  });

  it('buildLiveEdgeLogicalRange pins to lastIndex + rightOffset', () => {
    expect(buildLiveEdgeLogicalRange(100, 5, 50)).toEqual({
      from: 54,
      to: 104,
    });
    expect(buildLiveEdgeLogicalRange(100, 0, 50)).toEqual({
      from: 49,
      to: 99,
    });
    expect(buildLiveEdgeLogicalRange(0, 5, 50)).toBeNull();
  });

  it('resolveViewportCarryTarget returns null when candle count is zero', () => {
    const carry = buildViewportCarry(
      { from: 400, to: 510 },
      500,
      null,
      CHART_RIGHT_OFFSET_BARS,
    );
    expect(
      resolveViewportCarryTarget(carry, 0, CHART_RIGHT_OFFSET_BARS),
    ).toBeNull();
  });

  it('resolveViewportCarryTarget floors right offset at configured minimum', () => {
    const carry = buildViewportCarry(
      { from: 90, to: 99 },
      100,
      null,
      CHART_RIGHT_OFFSET_BARS,
    );
    expect(
      resolveViewportCarryTarget(carry, 200, CHART_RIGHT_OFFSET_BARS),
    ).toEqual({
      mode: 'logical',
      range: buildLiveEdgeLogicalRange(
        200,
        CHART_RIGHT_OFFSET_BARS,
        carry.visibleBarSpan,
      ),
    });
  });

  it('resolveViewportCarryTarget returns live-edge logical range', () => {
    const carry = buildViewportCarry(
      { from: 400, to: 510 },
      500,
      { from: 1, to: 2 },
      5,
    );
    expect(resolveViewportCarryTarget(carry, 600, 5)).toEqual({
      mode: 'logical',
      range: { from: 500, to: 610 },
    });
  });

  it('resolveViewportCarryTarget returns historical time range', () => {
    const carry = buildViewportCarry(
      { from: 10, to: 40 },
      100,
      { from: 1_700_000_000, to: 1_700_010_000 },
      5,
    );
    expect(carry.atLiveEdge).toBe(false);
    expect(resolveViewportCarryTarget(carry, 200, 5)).toEqual({
      mode: 'time',
      timeRange: { from: 1_700_000_000, to: 1_700_010_000 },
      rightOffsetBars: 5,
      visibleBarSpan: 30,
    });
  });

  it('buildViewportCarry records span, edge, and floored offset', () => {
    const carry = buildViewportCarry(
      { from: 400, to: 510 },
      500,
      { from: 1, to: 2 },
      5,
    );
    expect(carry).toEqual({
      rightOffsetBars: 11,
      visibleBarSpan: 110,
      atLiveEdge: true,
      timeRange: { from: 1, to: 2 },
    });
  });

  it('interval change live-edge: exact logical target for new bar count', () => {
    const prevBarCount = 3650;
    const nextBarCount = 900;
    const visibleBarSpan = 120;
    const rightOffsetBars = CHART_RIGHT_OFFSET_BARS;
    const carry = buildViewportCarry(
      {
        from: prevBarCount - 1 + rightOffsetBars - visibleBarSpan,
        to: prevBarCount - 1 + rightOffsetBars,
      },
      prevBarCount,
      { from: 1_700_000_000, to: 1_700_432_000 },
      rightOffsetBars,
    );
    expect(carry.atLiveEdge).toBe(true);
    expect(carry.visibleBarSpan).toBe(visibleBarSpan);
    expect(carry.rightOffsetBars).toBe(rightOffsetBars);

    const target = resolveViewportCarryTarget(
      carry,
      nextBarCount,
      rightOffsetBars,
    );
    expect(target).toEqual({
      mode: 'logical',
      range: {
        from: nextBarCount - 1 + rightOffsetBars - visibleBarSpan,
        to: nextBarCount - 1 + rightOffsetBars,
      },
    });
    expect(target).toEqual({
      mode: 'logical',
      range: buildLiveEdgeLogicalRange(
        nextBarCount,
        rightOffsetBars,
        visibleBarSpan,
      ),
    });
  });

  it('interval change historical: preserves time window exactly', () => {
    const timeRange = { from: 1_650_000_000, to: 1_660_000_000 };
    const carry = buildViewportCarry(
      { from: 20, to: 80 },
      500,
      timeRange,
      CHART_RIGHT_OFFSET_BARS,
    );
    expect(carry.atLiveEdge).toBe(false);
    expect(
      resolveViewportCarryTarget(carry, 3650, CHART_RIGHT_OFFSET_BARS),
    ).toEqual({
      mode: 'time',
      timeRange,
      rightOffsetBars: CHART_RIGHT_OFFSET_BARS,
      visibleBarSpan: 60,
    });
  });
});
