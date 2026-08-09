// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * @vitest-environment jsdom
 */

import { describe, expect, it, vi } from 'vitest';
import type { IChartApi } from 'lightweight-charts';
import {
  mapNativeCrosshairXToStack,
  resolveStackCrosshairXFromClient,
} from './chart-stack-crosshair.util';

describe('mapNativeCrosshairXToStack', () => {
  it('maps native plot X into stack-local coordinates', () => {
    expect(mapNativeCrosshairXToStack(120, 400, 50, 10)).toBe(160);
  });

  it('returns null outside plot width', () => {
    expect(mapNativeCrosshairXToStack(-1, 400, 50, 10)).toBeNull();
    expect(mapNativeCrosshairXToStack(400, 400, 50, 10)).toBeNull();
    expect(mapNativeCrosshairXToStack(120, 0, 50, 10)).toBeNull();
  });
});

describe('resolveStackCrosshairXFromClient', () => {
  function createChartStub(options: {
    plotWidth?: number;
    snappedX?: number | null;
    time?: number | null;
  }) {
    const coordinateToTime = vi.fn(() =>
      options.time !== undefined ? options.time : 1_700_000_000,
    );
    const timeToCoordinate = vi.fn(() =>
      options.snappedX !== undefined ? options.snappedX : 125,
    );
    const chart = {
      timeScale: () => ({
        width: () => options.plotWidth ?? 400,
        coordinateToTime,
        timeToCoordinate,
      }),
    } as unknown as IChartApi;
    const stack = {
      getBoundingClientRect: () => ({
        left: 10,
        top: 0,
        width: 500,
        height: 400,
      }),
    } as HTMLElement;
    const chartContainer = {
      getBoundingClientRect: () => ({
        left: 50,
        top: 0,
        width: 450,
        height: 200,
      }),
    } as HTMLElement;
    return { chart, stack, chartContainer, coordinateToTime, timeToCoordinate };
  }

  it('snaps clientX through coordinateToTime and timeToCoordinate', () => {
    const { chart, stack, chartContainer, coordinateToTime, timeToCoordinate } =
      createChartStub({});

    expect(
      resolveStackCrosshairXFromClient(180, stack, chart, chartContainer),
    ).toBe(165);
    expect(coordinateToTime).toHaveBeenCalledWith(130);
    expect(timeToCoordinate).toHaveBeenCalledWith(1_700_000_000);
  });

  it('uses snapped bar center instead of raw mouse pixel (lag regression)', () => {
    const { chart, stack, chartContainer, timeToCoordinate } = createChartStub({
      snappedX: 200,
    });

    const rawMouseClientX = 213;
    expect(
      resolveStackCrosshairXFromClient(
        rawMouseClientX,
        stack,
        chart,
        chartContainer,
      ),
    ).toBe(240);
    expect(timeToCoordinate).toHaveBeenCalled();
  });

  it('returns null when pointer is over the Y-axis gutter', () => {
    const { chart, stack, chartContainer } = createChartStub({
      plotWidth: 400,
    });

    expect(
      resolveStackCrosshairXFromClient(460, stack, chart, chartContainer),
    ).toBeNull();
    expect(
      resolveStackCrosshairXFromClient(49, stack, chart, chartContainer),
    ).toBeNull();
  });

  it('returns null when coordinateToTime cannot resolve a bar', () => {
    const { chart, stack, chartContainer } = createChartStub({ time: null });

    expect(
      resolveStackCrosshairXFromClient(180, stack, chart, chartContainer),
    ).toBeNull();
  });

  it('returns null when timeToCoordinate cannot map the snapped time', () => {
    const { chart, stack, chartContainer } = createChartStub({
      snappedX: null,
    });

    expect(
      resolveStackCrosshairXFromClient(180, stack, chart, chartContainer),
    ).toBeNull();
  });
});
