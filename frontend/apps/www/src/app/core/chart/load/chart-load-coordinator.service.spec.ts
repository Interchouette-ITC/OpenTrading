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
import { ChartLoadCoordinatorService } from './chart-load-coordinator.service';
import { ChartTimeScaleSyncService } from '../sync/chart-time-scale-sync.service';
import { ChartLoadDiagnosticsService } from './chart-load-diagnostics.service';
import type { OhlcCandle } from './chart.service';

function candle(openTime: number): OhlcCandle {
  return {
    open_time: openTime,
    open: 1,
    high: 2,
    low: 0.5,
    close: 1.5,
    volume: 10,
  };
}

function createMutableChartStub(
  initialRange: { from: number; to: number } | null,
  barCount = 100,
) {
  let range = initialRange;
  let timeRange = initialRange
    ? {
        from: 1_000_000 + initialRange.from * 60,
        to: 1_000_000 + initialRange.to * 60,
      }
    : null;
  const chart = {
    timeScale: () => ({
      getVisibleLogicalRange: () => range,
      setVisibleLogicalRange: (next: { from: number; to: number }) => {
        range = next;
        timeRange = {
          from: 1_000_000 + next.from * 60,
          to: 1_000_000 + next.to * 60,
        };
      },
      getVisibleRange: () => timeRange,
      setVisibleRange: (next: { from: number; to: number }) => {
        timeRange = { from: next.from, to: next.to };
        range = {
          from: (next.from - 1_000_000) / 60,
          to: (next.to - 1_000_000) / 60,
        };
      },
    }),
  };
  return {
    chart: () => chart as never,
    setRange: (next: { from: number; to: number } | null) => {
      range = next;
      timeRange = next
        ? {
            from: 1_000_000 + next.from * 60,
            to: 1_000_000 + next.to * 60,
          }
        : null;
    },
    getRange: () => range,
    getTimeRange: () => timeRange,
    barCount,
  };
}

function flushSettleAttempts(max = 8): void {
  for (let i = 0; i < max; i += 1) {
    vi.runOnlyPendingTimers();
  }
}

function makeCandles(count: number): OhlcCandle[] {
  return Array.from({ length: count }, (_, index) => candle(index + 1));
}

describe('ChartLoadCoordinatorService', () => {
  let coordinator: ChartLoadCoordinatorService;
  let sync: ChartTimeScaleSyncService;
  let commits: number;
  let settles: number;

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
    vi.useFakeTimers();
    vi.stubGlobal(
      'requestAnimationFrame',
      (cb: FrameRequestCallback): number =>
        setTimeout(() => cb(performance.now()), 0) as unknown as number,
    );
    vi.stubGlobal('cancelAnimationFrame', (id: number): void => {
      clearTimeout(id);
    });
    commits = 0;
    settles = 0;
    TestBed.configureTestingModule({
      providers: [
        ChartLoadCoordinatorService,
        ChartTimeScaleSyncService,
        {
          provide: ChartLoadDiagnosticsService,
          useValue: {
            isEnabled: () => false,
            log: vi.fn(),
            setPaneSnapProvider: vi.fn(),
            dumpObject: () => ({ events: [] }),
            elapsedMs: () => 0,
          },
        },
      ],
    });
    coordinator = TestBed.inject(ChartLoadCoordinatorService);
    sync = TestBed.inject(ChartTimeScaleSyncService);
    coordinator.setCommitHandler(() => {
      commits += 1;
    });
    coordinator.setSettleHandler(() => {
      settles += 1;
    });
  });

  afterEach(() => {
    coordinator.reset();
    vi.runOnlyPendingTimers();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  it('coalesces two snapshots into one commit', () => {
    coordinator.beginLoad('load-1');
    coordinator.offerSnapshot({
      candles: [candle(1)],
      source: 'ws',
    });
    coordinator.offerSnapshot({
      candles: [candle(1), candle(2)],
      source: 'ws',
    });

    expect(commits).toBe(0);
    vi.advanceTimersByTime(50);
    expect(commits).toBe(1);
    expect(coordinator.getPhase()).toBe('committed');
  });

  it('resumes sync once after all registered panes are ready', () => {
    const resumeSpy = vi.spyOn(sync, 'resumeSync');
    sync.pauseSync();
    const pricePane = createMutableChartStub({ from: 0, to: 1 }, 2);
    const volumePane = createMutableChartStub({ from: 0, to: 1 }, 2);
    sync.register('s0::price', pricePane.chart, () => pricePane.barCount);
    sync.register('s0::volume', volumePane.chart, () => volumePane.barCount);

    coordinator.beginLoad('load-1');
    coordinator.offerSnapshot({
      candles: [candle(1)],
      source: 'ws',
    });
    vi.advanceTimersByTime(50);

    coordinator.notifyPaneReady('s0::price');
    coordinator.notifyPaneReady('s0::volume');

    vi.runAllTimers();
    for (let i = 0; i < 4; i += 1) {
      vi.runOnlyPendingTimers();
    }

    expect(resumeSpy).toHaveBeenCalledTimes(1);
    expect(coordinator.getPhase()).toBe('settled');
    expect(settles).toBe(1);
  });

  it('passes live snapshots through after settled without coalesce', () => {
    coordinator.beginLoad('load-1');
    coordinator.offerSnapshot({
      candles: [candle(1)],
      source: 'ws',
    });
    vi.advanceTimersByTime(50);
    const pricePane = createMutableChartStub({ from: 0, to: 1 }, 2);
    sync.register('s0::price', pricePane.chart, () => pricePane.barCount);
    coordinator.notifyPaneReady('s0::price');
    vi.runAllTimers();

    expect(coordinator.getPhase()).toBe('settled');
    commits = 0;

    coordinator.offerSnapshot({
      candles: [candle(1), candle(2)],
      source: 'ws',
    });

    expect(commits).toBe(1);
    expect(coordinator.getPhase()).toBe('settled');
  });

  it('defers settle until price pane has visible logical range', () => {
    const resumeSpy = vi.spyOn(sync, 'resumeSync');
    sync.pauseSync();
    const pricePane = createMutableChartStub(null);
    sync.register('s0::price', pricePane.chart, () => pricePane.barCount);

    coordinator.beginLoad('load-1');
    coordinator.offerSnapshot({ candles: [candle(1)], source: 'ws' });
    vi.advanceTimersByTime(50);

    coordinator.notifyPaneReady('s0::price');
    flushSettleAttempts(4);

    expect(resumeSpy).not.toHaveBeenCalled();
    expect(coordinator.getPhase()).toBe('committed');

    pricePane.setRange({ from: 0, to: 1 });
    flushSettleAttempts(4);

    expect(resumeSpy).toHaveBeenCalledTimes(1);
    expect(coordinator.getPhase()).toBe('settled');
    expect(settles).toBe(1);
  });

  it('reset resumes sync when load was paused', () => {
    const resumeSpy = vi.spyOn(sync, 'resumeSync');
    sync.pauseSync();
    coordinator.beginLoad('load-1');
    coordinator.reset();
    expect(resumeSpy).toHaveBeenCalledTimes(1);
  });

  it('coalesces three snapshots into one commit', () => {
    coordinator.beginLoad('load-1');
    coordinator.offerSnapshot({ candles: [candle(1)], source: 'ws' });
    coordinator.offerSnapshot({
      candles: [candle(1), candle(2)],
      source: 'ws',
    });
    coordinator.offerSnapshot({
      candles: [candle(1), candle(2), candle(3)],
      source: 'ws',
    });

    vi.advanceTimersByTime(50);
    expect(commits).toBe(1);
    expect(coordinator.getPhase()).toBe('committed');
  });

  it('drops snapshots offered during committed phase before settle', () => {
    const volumePane = createMutableChartStub({ from: 0, to: 1 }, 2);
    sync.register('s0::volume', volumePane.chart, () => volumePane.barCount);
    coordinator.beginLoad('load-1');
    coordinator.offerSnapshot({ candles: [candle(1)], source: 'ws' });
    vi.advanceTimersByTime(50);
    expect(commits).toBe(1);
    expect(coordinator.getPhase()).toBe('committed');

    coordinator.offerSnapshot({
      candles: [candle(1), candle(2)],
      source: 'ws',
    });

    expect(commits).toBe(1);
    expect(coordinator.getPhase()).toBe('committed');
  });

  it('settle re-applies viewport carry when carry was already applied on setData', () => {
    const applyCarrySpy = vi.spyOn(sync, 'applyViewportCarry');
    const publishSpy = vi.spyOn(sync, 'publishInitialSyncFromRegistry');
    sync.pauseSync();

    const pricePane = createMutableChartStub({ from: 500, to: 610 }, 500);
    const volumePane = createMutableChartStub({ from: 500, to: 610 }, 500);
    sync.register('s0::price', pricePane.chart, () => pricePane.barCount);
    sync.register('s0::volume', volumePane.chart, () => volumePane.barCount);

    sync.publishCandleRangeFromPane('s0::price', { from: 400, to: 510 });
    sync.captureViewportCarryForIntervalChange();
    sync.clearAuthoritativeRange();
    sync.applyPendingViewportCarryToPane('s0::price', 600);
    sync.applyPendingViewportCarryToPane('s0::volume', 600);

    applyCarrySpy.mockClear();
    publishSpy.mockClear();

    coordinator.beginLoad('load-interval');
    coordinator.offerSnapshot({ candles: makeCandles(600), source: 'ws' });
    vi.advanceTimersByTime(50);
    coordinator.notifyPaneReady('s0::price');
    coordinator.notifyPaneReady('s0::volume');
    flushSettleAttempts(8);

    expect(coordinator.getPhase()).toBe('settled');
    expect(applyCarrySpy).toHaveBeenCalled();
    expect(publishSpy).not.toHaveBeenCalled();
    expect(sync.hasPendingViewportCarry()).toBe(false);
  });

  it('settle applies viewport carry fallback for panes that missed setData apply', () => {
    sync.pauseSync();

    const pricePane = createMutableChartStub({ from: 500, to: 610 }, 500);
    const volumePane = createMutableChartStub({ from: 0, to: 1 }, 500);
    sync.register('s0::price', pricePane.chart, () => pricePane.barCount);
    sync.register('s0::volume', volumePane.chart, () => volumePane.barCount);

    sync.publishCandleRangeFromPane('s0::price', { from: 400, to: 510 });
    sync.captureViewportCarryForIntervalChange();
    sync.clearAuthoritativeRange();
    sync.applyPendingViewportCarryToPane('s0::price', 600);

    coordinator.beginLoad('load-interval-fallback');
    coordinator.offerSnapshot({ candles: makeCandles(600), source: 'ws' });
    vi.advanceTimersByTime(50);
    coordinator.notifyPaneReady('s0::price');
    coordinator.notifyPaneReady('s0::volume');
    flushSettleAttempts(8);

    expect(coordinator.getPhase()).toBe('settled');
    expect(pricePane.getRange()).toEqual({ from: 500, to: 610 });
    expect(volumePane.getRange()).toEqual({ from: 500, to: 610 });
    expect(sync.hasPendingViewportCarry()).toBe(false);
  });

  it('settle does not live-edge snap when historical carry was already applied', () => {
    const publishSpy = vi.spyOn(sync, 'publishInitialSyncFromRegistry');
    sync.pauseSync();

    const historical = { from: 100, to: 210 };
    const pricePane = createMutableChartStub(historical, 500);
    const volumePane = createMutableChartStub(historical, 500);
    sync.register('s0::price', pricePane.chart, () => pricePane.barCount);
    sync.register('s0::volume', volumePane.chart, () => volumePane.barCount);

    sync.publishCandleRangeFromPane('s0::price', historical);
    sync.captureViewportCarryForIntervalChange();
    sync.clearAuthoritativeRange();
    expect(sync.applyPendingViewportCarryToPane('s0::price', 600)).toBe(true);
    expect(sync.applyPendingViewportCarryToPane('s0::volume', 600)).toBe(true);
    expect(sync.needsViewportCarryFallback(['s0::price', 's0::volume'])).toBe(
      false,
    );

    const carried = sync.getLastCandleRange();
    const carriedTime = sync.getLastVisibleTimeRange();
    expect(carried).not.toBeNull();
    expect(carriedTime).not.toBeNull();
    if (carried == null || carriedTime == null) {
      return;
    }
    const liveEdgeTo = 600 - 1 + 10;
    expect(carried.to).toBeLessThan(liveEdgeTo - 1);

    coordinator.beginLoad('load-historical-carry');
    coordinator.offerSnapshot({ candles: makeCandles(600), source: 'ws' });
    vi.advanceTimersByTime(50);
    coordinator.notifyPaneReady('s0::price');
    coordinator.notifyPaneReady('s0::volume');
    flushSettleAttempts(8);

    expect(coordinator.getPhase()).toBe('settled');
    expect(publishSpy).not.toHaveBeenCalled();
    expect(pricePane.getRange()).toEqual(carried);
    expect(volumePane.getRange()).toEqual(carried);
    expect(pricePane.getRange()?.to).toBeLessThan(liveEdgeTo - 1);
    expect(pricePane.getTimeRange()).toEqual(carriedTime);
    expect(sync.hasPendingViewportCarry()).toBe(false);
  });

  it('invokes settleHandler after load_settled when diagnostics are enabled', () => {
    TestBed.resetTestingModule();
    const log = vi.fn();
    const order: string[] = [];
    TestBed.configureTestingModule({
      providers: [
        ChartLoadCoordinatorService,
        ChartTimeScaleSyncService,
        {
          provide: ChartLoadDiagnosticsService,
          useValue: {
            isEnabled: () => true,
            log: (event: string) => {
              order.push(`log:${event}`);
              log(event);
            },
            setPaneSnapProvider: vi.fn(),
            dumpObject: () => ({ events: [] }),
            elapsedMs: () => 0,
          },
        },
      ],
    });
    coordinator = TestBed.inject(ChartLoadCoordinatorService);
    sync = TestBed.inject(ChartTimeScaleSyncService);
    coordinator.setCommitHandler(() => {
      commits += 1;
    });
    coordinator.setSettleHandler(() => {
      order.push('settleHandler');
      settles += 1;
    });

    sync.pauseSync();
    const pricePane = createMutableChartStub({ from: 0, to: 1 }, 2);
    sync.register('s0::price', pricePane.chart, () => pricePane.barCount);

    coordinator.beginLoad('load-diag-order');
    coordinator.offerSnapshot({ candles: [candle(1)], source: 'ws' });
    vi.advanceTimersByTime(50);
    coordinator.notifyPaneReady('s0::price');
    flushSettleAttempts(8);

    expect(coordinator.getPhase()).toBe('settled');
    expect(log).toHaveBeenCalledWith('load_settled');
    expect(order.indexOf('log:load_settled')).toBeGreaterThanOrEqual(0);
    expect(order.indexOf('settleHandler')).toBeGreaterThan(
      order.indexOf('log:load_settled'),
    );
  });
});
