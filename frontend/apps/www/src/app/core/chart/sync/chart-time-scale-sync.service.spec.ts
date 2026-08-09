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
import type { IChartApi } from 'lightweight-charts';
import { ChartTimeScaleSyncService } from './chart-time-scale-sync.service';

function createSyncService(): ChartTimeScaleSyncService {
  return TestBed.inject(ChartTimeScaleSyncService);
}

function createChartStub(
  visibleRange: { from: number; to: number } | null = null,
  barCount = 500,
) {
  const setVisibleLogicalRange = vi.fn((next: { from: number; to: number }) => {
    range = next;
    timeRange = logicalRangeToTimeRange(next);
  });
  const setVisibleRange = vi.fn((next: { from: number; to: number }) => {
    timeRange = { from: next.from, to: next.to };
    range = timeRangeToLogicalRange(timeRange);
  });
  let range = visibleRange;
  let timeRange = visibleRange ? logicalRangeToTimeRange(visibleRange) : null;
  return {
    setVisibleLogicalRange,
    setVisibleRange,
    barCount,
    chart: {
      timeScale: () => ({
        setVisibleLogicalRange,
        setVisibleRange,
        getVisibleLogicalRange: () => range,
        getVisibleRange: () => timeRange,
      }),
    },
  };
}

function logicalRangeToTimeRange(range: { from: number; to: number }): {
  from: number;
  to: number;
} {
  return { from: 1_000_000 + range.from * 60, to: 1_000_000 + range.to * 60 };
}

function timeRangeToLogicalRange(range: { from: number; to: number }): {
  from: number;
  to: number;
} {
  return {
    from: (range.from - 1_000_000) / 60,
    to: (range.to - 1_000_000) / 60,
  };
}

function registerStub(
  service: ChartTimeScaleSyncService,
  syncId: string,
  stub: ReturnType<typeof createChartStub>,
): void {
  service.register(
    syncId,
    () => stub.chart as unknown as IChartApi,
    () => stub.barCount,
  );
}

function expectPanesAligned(
  stubs: ReturnType<typeof createChartStub>[],
  expected: { from: number; to: number },
): void {
  for (const stub of stubs) {
    expect(stub.chart.timeScale().getVisibleLogicalRange()).toEqual(expected);
  }
}

function flushLiveTickCommits(): void {
  vi.runAllTimers();
  vi.runAllTimers();
  vi.runAllTimers();
}

describe('ChartTimeScaleSyncService', () => {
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
    TestBed.configureTestingModule({
      providers: [ChartTimeScaleSyncService],
    });
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  it('propagates AH price pan to MACD in another layout section', () => {
    const service = createSyncService();
    const price = createChartStub();
    const macd = createChartStub();

    registerStub(service, 'section-0::price', price);
    registerStub(service, 'section-1::macd', macd);

    service.onVisibleLogicalRangeChange('section-0::price', {
      from: 100,
      to: 200,
    });

    expect(macd.setVisibleLogicalRange).toHaveBeenCalledWith({
      from: 100,
      to: 200,
    });
    expect(price.setVisibleLogicalRange).not.toHaveBeenCalled();
  });

  it('does not propagate while sync is paused', () => {
    const service = createSyncService();
    const macd = createChartStub();
    const rsi = createChartStub();

    registerStub(service, 's1::macd', macd);
    registerStub(service, 's1::rsi', rsi);
    service.pauseSync();

    service.onVisibleLogicalRangeChange('s1::macd', { from: 10, to: 50 });

    expect(rsi.setVisibleLogicalRange).not.toHaveBeenCalled();
  });

  it('resumeSync is idempotent when sync is already active', () => {
    const service = createSyncService();
    service.resumeSync();
    service.resumeSync();
    expect(service.isPaused()).toBe(false);
  });

  it('publishInitialSyncFromRegistry copies widest pane range to other panes', () => {
    const service = createSyncService();
    const price = createChartStub({ from: 900, to: 999 }, 1000);
    const volume = createChartStub({ from: 900, to: 997 }, 1000);

    registerStub(service, 's0::price', price);
    registerStub(service, 's0::volume', volume);

    const published = service.publishInitialSyncFromRegistry([
      's0::price',
      's0::volume',
    ]);

    expect(published).toEqual({ from: 900, to: 999 });
    expectPanesAligned([volume], { from: 900, to: 999 });
    expect(price.setVisibleLogicalRange).not.toHaveBeenCalled();
  });

  it('publishInitialSyncFromRegistry picks widest to regardless of pane type', () => {
    const service = createSyncService();
    const volume = createChartStub({ from: 900, to: 997 }, 1000);
    const macd = createChartStub({ from: 900, to: 999 }, 1000);

    registerStub(service, 's0::volume', volume);
    registerStub(service, 's0::macd', macd);

    const published = service.publishInitialSyncFromRegistry([
      's0::volume',
      's0::macd',
    ]);

    expect(published).toEqual({ from: 900, to: 999 });
    expect(volume.setVisibleLogicalRange).toHaveBeenCalledWith({
      from: 900,
      to: 999,
    });
    expect(macd.setVisibleLogicalRange).not.toHaveBeenCalled();
  });

  it('applyCandleRangeToChart sets range without propagating', () => {
    const service = createSyncService();
    const price = createChartStub({ from: 4800, to: 5000 }, 5000);
    const macd = createChartStub({ from: 4800, to: 5000 }, 5000);

    registerStub(service, 's0::price', price);
    registerStub(service, 's0::macd', macd);

    const applied = service.applyCandleRangeToChart('s0::price', {
      from: 3000,
      to: 3500,
    });

    expect(applied).toBe(true);
    expect(price.setVisibleLogicalRange).toHaveBeenCalledWith({
      from: 3000,
      to: 3500,
    });
    expect(macd.setVisibleLogicalRange).not.toHaveBeenCalled();
  });

  it('publishCandleRangeFromPane propagates restored leave range to indicators', () => {
    const service = createSyncService();
    const price = createChartStub({ from: 900, to: 997 }, 1000);
    const macd = createChartStub({ from: 900, to: 997 }, 1000);
    const rsi = createChartStub({ from: 900, to: 997 }, 1000);

    registerStub(service, 's0::price', price);
    registerStub(service, 's0::macd', macd);
    registerStub(service, 's0::rsi', rsi);

    service.publishCandleRangeFromPane('s0::price', { from: 3000, to: 3200 });

    expect(service.getLastCandleRange()).toEqual({ from: 3000, to: 3200 });
    expect(macd.setVisibleLogicalRange).toHaveBeenCalledWith({
      from: 3000,
      to: 3200,
    });
    expect(rsi.setVisibleLogicalRange).toHaveBeenCalledWith({
      from: 3000,
      to: 3200,
    });
  });

  it.each([
    {
      label: 'two panes',
      paneIds: ['s0::price', 's1::macd'],
    },
    {
      label: 'four panes',
      paneIds: ['s0::price', 's1::volume', 's2::macd', 's3::rsi'],
    },
    {
      label: 'example layout',
      paneIds: [
        's0::price',
        's1::volume',
        's2::macd',
        's3::rsi',
        's4::mfi',
        's5::price',
      ],
    },
  ])(
    'extendAllCandlePanesForAddedBars shifts tail-anchored range on every registered pane ($label)',
    ({ paneIds }) => {
      const service = createSyncService();
      const stubs = paneIds.map(() => createChartStub({ from: 100, to: 499 }));

      paneIds.forEach((paneId, index) => {
        registerStub(service, paneId, stubs[index]);
      });
      service.setAuthoritativeCandleRange({ from: 100, to: 499 });
      service.setAuthoritativeVisibleTimeRange(
        logicalRangeToTimeRange({ from: 100, to: 499 }),
      );

      const applied = service.extendAllCandlePanesForAddedBars(500, 501);

      expect(applied).toBe(true);
      for (const stub of stubs) {
        expect(stub.setVisibleLogicalRange).toHaveBeenCalledWith({
          from: 101,
          to: 500,
        });
      }
      expect(service.getLastCandleRange()).toEqual({ from: 101, to: 500 });
    },
  );

  it('extendAllCandlePanesForAddedBars is no-op when not tail-anchored', () => {
    const service = createSyncService();
    const price = createChartStub({ from: 100, to: 200 });
    const macd = createChartStub({ from: 100, to: 200 });

    registerStub(service, 's0::price', price);
    registerStub(service, 's0::macd', macd);
    service.setAuthoritativeCandleRange({ from: 100, to: 200 });

    const applied = service.extendAllCandlePanesForAddedBars(500, 501);

    expect(applied).toBe(false);
    expect(macd.setVisibleLogicalRange).not.toHaveBeenCalled();
  });

  it('commitLiveTickViewport does not move viewport on forming tick', () => {
    const service = createSyncService();
    const price = createChartStub({ from: 100, to: 499 });
    const macd = createChartStub({ from: 100, to: 480 });
    const rsi = createChartStub({ from: 100, to: 470 });

    registerStub(service, 's0::price', price);
    registerStub(service, 's0::macd', macd);
    registerStub(service, 's0::rsi', rsi);
    service.setAuthoritativeCandleRange({ from: 100, to: 499 });
    service.setAuthoritativeVisibleTimeRange(
      logicalRangeToTimeRange({ from: 100, to: 499 }),
    );

    price.setVisibleLogicalRange.mockClear();
    macd.setVisibleLogicalRange.mockClear();
    rsi.setVisibleLogicalRange.mockClear();

    const committed = service.commitLiveTickViewport(500, 500, 1, 60);

    expect(committed).toBe(true);
    expect(price.setVisibleLogicalRange).not.toHaveBeenCalled();
    expect(macd.setVisibleLogicalRange).not.toHaveBeenCalled();
    expect(rsi.setVisibleLogicalRange).not.toHaveBeenCalled();
    expect(service.getLastCandleRange()).toEqual({ from: 100, to: 499 });
  });

  it('commitLiveTickViewport extends range on new bar', () => {
    const service = createSyncService();
    const price = createChartStub({ from: 100, to: 499 });
    const macd = createChartStub({ from: 100, to: 499 });

    registerStub(service, 's0::price', price);
    registerStub(service, 's0::macd', macd);
    service.setAuthoritativeCandleRange({ from: 100, to: 499 });
    service.setAuthoritativeVisibleTimeRange(
      logicalRangeToTimeRange({ from: 100, to: 499 }),
    );

    service.commitLiveTickViewport(
      500,
      501,
      1,
      60,
      (1_000_000 + 500 * 60) * 1000,
      (1_000_000 + 499 * 60) * 1000,
      { from: 100, to: 499 },
      logicalRangeToTimeRange({ from: 100, to: 499 }),
    );

    expectPanesAligned([price, macd], { from: 101, to: 500 });
    expect(service.getLastCandleRange()).toEqual({ from: 101, to: 500 });
  });

  it('commitLiveTickViewport realigns when price pane pre-shifted on new bar (LWC default)', () => {
    const service = createSyncService();
    const price = createChartStub({ from: 100, to: 499 });
    const macd = createChartStub({ from: 100, to: 499 });
    const rsi = createChartStub({ from: 100, to: 499 });
    const volume = createChartStub({ from: 100, to: 499 });

    registerStub(service, 's0::price', price);
    registerStub(service, 's1::volume', volume);
    registerStub(service, 's2::macd', macd);
    registerStub(service, 's3::rsi', rsi);
    service.setAuthoritativeCandleRange({ from: 100, to: 499 });
    service.setAuthoritativeVisibleTimeRange(
      logicalRangeToTimeRange({ from: 100, to: 499 }),
    );

    price.chart.timeScale().setVisibleLogicalRange({ from: 101, to: 500 });
    price.chart
      .timeScale()
      .setVisibleRange(logicalRangeToTimeRange({ from: 101, to: 500 }));

    const tailOpenTimeMs = (1_000_000 + 500 * 60) * 1000;
    const prevTailOpenTimeMs = (1_000_000 + 499 * 60) * 1000;
    service.commitLiveTickViewport(
      500,
      501,
      1,
      60,
      tailOpenTimeMs,
      prevTailOpenTimeMs,
      { from: 100, to: 499 },
      logicalRangeToTimeRange({ from: 100, to: 499 }),
    );

    expectPanesAligned([price, macd, rsi, volume], { from: 101, to: 500 });
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(vi.fn());
    service.checkLiveTickAlignment('live_tick_post_commit');
    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('commitLiveTickViewport restores tick-start logical on head roll without bar add', () => {
    const service = createSyncService();
    const startLogical = { from: 1374, to: 1499 };
    const priceDrifted = { from: 1375, to: 1500 };
    const startTime = logicalRangeToTimeRange(startLogical);
    const tailTime = logicalRangeToTimeRange(priceDrifted);
    const price = createChartStub(priceDrifted);
    const volume = createChartStub({ from: 1374, to: 1499 });
    const macd = createChartStub({ from: 1374, to: 1499 });

    registerStub(service, 's0::price', price);
    registerStub(service, 's1::volume', volume);
    registerStub(service, 's2::macd', macd);
    service.setAuthoritativeCandleRange(startLogical);
    service.setAuthoritativeVisibleTimeRange(startTime);

    price.chart.timeScale().setVisibleRange(tailTime);

    service.commitLiveTickViewport(
      1500,
      1500,
      1,
      60,
      tailTime.to * 1000,
      startTime.to * 1000,
      startLogical,
      startTime,
    );

    expectPanesAligned([price, volume, macd], startLogical);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(vi.fn());
    service.checkLiveTickAlignment('live_tick_post_commit', 1);
    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('commitLiveTickViewport holds logical range on rolling window tail advance with unchanged count', () => {
    const service = createSyncService();
    const startLogical = { from: 1374.3333333333333, to: 1500 };
    const startTime = { from: 1_784_109_900, to: 1_784_117_400 };
    const price = createChartStub(startLogical);
    const macd = createChartStub(startLogical);

    registerStub(service, 's0::price', price);
    registerStub(service, 's2::macd', macd);
    service.setAuthoritativeCandleRange(startLogical);
    service.setAuthoritativeVisibleTimeRange(startTime);

    service.commitLiveTickViewport(
      1500,
      1500,
      2,
      60,
      1_784_117_460_000,
      1_784_117_400_000,
      startLogical,
      startTime,
    );

    expect(price.setVisibleLogicalRange).toHaveBeenLastCalledWith(startLogical);
    expect(macd.setVisibleLogicalRange).toHaveBeenLastCalledWith(startLogical);
    expectPanesAligned([price, macd], startLogical);
  });

  it('commitLiveTickViewport realigns all panes after rolling window shrink', () => {
    const service = createSyncService();
    const startTime = logicalRangeToTimeRange({ from: 1374, to: 1499 });
    const price = createChartStub({ from: 1374, to: 1499 }, 1500);
    const macd = createChartStub({ from: 1373, to: 1498 }, 1499);

    registerStub(service, 's0::price', price);
    registerStub(service, 's2::macd', macd);
    service.setAuthoritativeCandleRange({ from: 1374, to: 1499 });
    service.setAuthoritativeVisibleTimeRange(startTime);

    service.commitLiveTickViewport(
      1500,
      1499,
      3,
      60,
      1_784_118_060_000,
      1_784_118_060_000,
      { from: 1374, to: 1499 },
      startTime,
    );

    expectPanesAligned([price, macd], { from: 1373, to: 1498 });
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(vi.fn());
    service.checkLiveTickAlignment('live_tick_post_commit', 3);
    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('notifyLiveDataApplied commits after all registered panes report', () => {
    const service = createSyncService();
    const price = createChartStub({ from: 100, to: 499 });
    const macd = createChartStub({ from: 100, to: 480 });

    registerStub(service, 's0::price', price);
    registerStub(service, 's0::macd', macd);
    service.setAuthoritativeCandleRange({ from: 100, to: 499 });
    service.setAuthoritativeVisibleTimeRange(
      logicalRangeToTimeRange({ from: 100, to: 499 }),
    );

    service.beginLiveTick(7, 500, 500, 2_000_000, 2_000_000, 60);
    service.notifyLiveDataApplied('s0::price', 7);
    expect(macd.setVisibleLogicalRange).not.toHaveBeenCalled();

    service.notifyLiveDataApplied('s0::macd', 7);
    flushLiveTickCommits();
    expect(macd.setVisibleLogicalRange).not.toHaveBeenCalled();
  });

  it('commitLiveTickViewport uses lastCandleRange not a wider price pane viewport', () => {
    const service = createSyncService();
    const primaryPrice = createChartStub({ from: 100, to: 520 });
    const patternPrice = createChartStub({ from: 100, to: 510 });
    const macd = createChartStub({ from: 100, to: 480 });

    registerStub(service, 's0::price', primaryPrice);
    registerStub(service, 's5::price', patternPrice);
    registerStub(service, 's0::macd', macd);
    service.setAuthoritativeCandleRange({ from: 100, to: 499 });
    service.setAuthoritativeVisibleTimeRange(
      logicalRangeToTimeRange({ from: 100, to: 499 }),
    );

    service.commitLiveTickViewport(500, 500, 2, 60);

    expect(primaryPrice.setVisibleLogicalRange).not.toHaveBeenCalled();
    expect(patternPrice.setVisibleLogicalRange).not.toHaveBeenCalled();
    expect(macd.setVisibleLogicalRange).not.toHaveBeenCalled();
  });

  it('commitLiveTickViewport works when no price pane is registered', () => {
    const service = createSyncService();
    const volume = createChartStub({ from: 100, to: 480 });
    const macd = createChartStub({ from: 100, to: 470 });

    registerStub(service, 's1::volume', volume);
    registerStub(service, 's2::macd', macd);
    service.setAuthoritativeCandleRange({ from: 100, to: 499 });
    service.setAuthoritativeVisibleTimeRange(
      logicalRangeToTimeRange({ from: 100, to: 499 }),
    );

    const committed = service.commitLiveTickViewport(
      500,
      501,
      3,
      60,
      (1_000_000 + 500 * 60) * 1000,
      (1_000_000 + 499 * 60) * 1000,
      { from: 100, to: 499 },
      logicalRangeToTimeRange({ from: 100, to: 499 }),
    );

    expect(committed).toBe(true);
    expectPanesAligned([volume, macd], { from: 101, to: 500 });
  });

  it('extendAllCandlePanesForAddedBars uses lastCandleRange not live pane drift', () => {
    const service = createSyncService();
    const price = createChartStub({ from: 100, to: 520 });
    const macd = createChartStub({ from: 100, to: 480 });

    registerStub(service, 's0::price', price);
    registerStub(service, 's0::macd', macd);
    service.setAuthoritativeCandleRange({ from: 100, to: 499 });
    service.setAuthoritativeVisibleTimeRange(
      logicalRangeToTimeRange({ from: 100, to: 499 }),
    );

    const applied = service.extendAllCandlePanesForAddedBars(500, 501);

    expect(applied).toBe(true);
    expect(macd.setVisibleLogicalRange).toHaveBeenCalledWith({
      from: 101,
      to: 500,
    });
    expect(price.setVisibleLogicalRange).toHaveBeenCalledWith({
      from: 101,
      to: 500,
    });
  });

  it.each([
    { label: 'two panes', paneIds: ['s0::price', 's1::macd'] },
    {
      label: 'example layout',
      paneIds: [
        's0::price',
        's1::volume',
        's2::macd',
        's3::rsi',
        's4::mfi',
        's5::price',
      ],
    },
  ])(
    'live tick barrier keeps panes aligned across $label for mixed ticks',
    ({ paneIds }) => {
      const service = createSyncService();
      const stubs = paneIds.map(() => createChartStub({ from: 100, to: 499 }));
      paneIds.forEach((paneId, index) => {
        registerStub(service, paneId, stubs[index]);
      });
      service.setAuthoritativeCandleRange({ from: 100, to: 499 });
      service.setAuthoritativeVisibleTimeRange(
        logicalRangeToTimeRange({ from: 100, to: 499 }),
      );

      let barCount = 500;
      let expectedFrom = 100;
      let expectedTo = 499;
      let prevTailOpenTimeMs = (1_000_000 + expectedTo * 60) * 1000;
      for (let tick = 1; tick <= 20; tick += 1) {
        const prevCount = barCount;
        const isNewBar = tick % 3 === 0;
        if (isNewBar) {
          barCount += 1;
          expectedFrom += 1;
          expectedTo += 1;
        }
        const tailOpenTimeMs = (1_000_000 + expectedTo * 60) * 1000;
        service.beginLiveTick(
          tick,
          prevCount,
          barCount,
          tailOpenTimeMs,
          prevTailOpenTimeMs,
          60,
        );
        prevTailOpenTimeMs = tailOpenTimeMs;
        for (const paneId of paneIds) {
          service.notifyLiveDataApplied(paneId, tick);
        }
        flushLiveTickCommits();
        expectPanesAligned(stubs, { from: expectedFrom, to: expectedTo });
      }
    },
  );

  it('checkLiveTickAlignment warns on post-commit desync only', () => {
    const service = createSyncService();
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(vi.fn());
    const price = createChartStub({ from: 100, to: 499 });
    const macd = createChartStub({ from: 100, to: 480 });

    registerStub(service, 's0::price', price);
    registerStub(service, 's0::macd', macd);
    service.setAuthoritativeCandleRange({ from: 100, to: 499 });
    service.setAuthoritativeVisibleTimeRange(
      logicalRangeToTimeRange({ from: 100, to: 499 }),
    );

    service.checkLiveTickAlignment('live_tick_post_commit');
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('[ChartSync:DESYNC]'),
    );

    warnSpy.mockClear();
    service.checkLiveTickAlignment('diagnostic');
    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('runWithoutRangePropagation blocks range events during setData', () => {
    const service = createSyncService();
    const price = createChartStub();
    const macd = createChartStub();

    registerStub(service, 's0::price', price);
    registerStub(service, 's0::macd', macd);

    service.runWithoutRangePropagation(() => {
      service.onVisibleLogicalRangeChange('s0::macd', { from: 50, to: 150 });
    });

    expect(macd.setVisibleLogicalRange).not.toHaveBeenCalled();
    expect(price.setVisibleLogicalRange).not.toHaveBeenCalled();
  });

  it('pan with negative from propagates unchanged to all panes', () => {
    const service = createSyncService();
    const price = createChartStub();
    const macd = createChartStub();
    const rsi = createChartStub();

    registerStub(service, 's0::price', price);
    registerStub(service, 's0::macd', macd);
    registerStub(service, 's0::rsi', rsi);

    service.onVisibleLogicalRangeChange('s0::price', { from: -30, to: 70 });

    expect(macd.setVisibleLogicalRange).toHaveBeenCalledWith({
      from: -30,
      to: 70,
    });
    expect(rsi.setVisibleLogicalRange).toHaveBeenCalledWith({
      from: -30,
      to: 70,
    });
  });

  it('pan with future whitespace propagates unchanged', () => {
    const service = createSyncService();
    const price = createChartStub(null, 500);
    const macd = createChartStub(null, 500);
    const rsi = createChartStub(null, 500);

    registerStub(service, 's0::price', price);
    registerStub(service, 's0::macd', macd);
    registerStub(service, 's0::rsi', rsi);

    service.onVisibleLogicalRangeChange('s0::price', { from: 450, to: 550 });

    expect(macd.setVisibleLogicalRange).toHaveBeenCalledWith({
      from: 450,
      to: 550,
    });
    expect(rsi.setVisibleLogicalRange).toHaveBeenCalledWith({
      from: 450,
      to: 550,
    });
  });

  it('six-pane pan sync copies identical range to every other pane', () => {
    const service = createSyncService();
    const price = createChartStub();
    const volume = createChartStub();
    const macd = createChartStub();
    const rsi = createChartStub();
    const mfi = createChartStub();
    const patternPrice = createChartStub();

    registerStub(service, 's0::price', price);
    registerStub(service, 's0::volume', volume);
    registerStub(service, 's0::macd', macd);
    registerStub(service, 's0::rsi', rsi);
    registerStub(service, 's0::mfi', mfi);
    registerStub(service, 's5::price', patternPrice);

    service.onVisibleLogicalRangeChange('s0::macd', { from: 120, to: 220 });

    const expected = { from: 120, to: 220 };
    expect(price.setVisibleLogicalRange).toHaveBeenCalledWith(expected);
    expect(volume.setVisibleLogicalRange).toHaveBeenCalledWith(expected);
    expect(rsi.setVisibleLogicalRange).toHaveBeenCalledWith(expected);
    expect(mfi.setVisibleLogicalRange).toHaveBeenCalledWith(expected);
    expect(patternPrice.setVisibleLogicalRange).toHaveBeenCalledWith(expected);
    expect(macd.setVisibleLogicalRange).not.toHaveBeenCalled();
  });

  it('applyCandleRangeToChart sets range as-is without propagating', () => {
    const service = createSyncService();
    const rsi = createChartStub({ from: 10, to: 100 }, 500);

    registerStub(service, 's0::rsi', rsi);

    service.applyCandleRangeToChart('s0::rsi', { from: 4800, to: 5000 });

    expect(rsi.setVisibleLogicalRange).toHaveBeenCalledWith({
      from: 4800,
      to: 5000,
    });
  });

  it('applyCandleRangeToChart does not bump tail logical range to barCount', () => {
    const service = createSyncService();
    const macd = createChartStub({ from: 400, to: 498 }, 500);

    registerStub(service, 's1::macd', macd);
    service.applyCandleRangeToChart('s1::macd', { from: 400, to: 499 }, true);

    expect(macd.setVisibleLogicalRange).toHaveBeenCalledWith({
      from: 400,
      to: 499,
    });
  });

  it('clears authoritative range on demand', () => {
    const service = createSyncService();
    const price = createChartStub({ from: 100, to: 200 }, 500);

    registerStub(service, 's0::price', price);

    service.publishCandleRangeFromPane('s0::price', { from: 100, to: 200 });
    expect(service.getLastCandleRange()).toEqual({ from: 100, to: 200 });

    service.clearAuthoritativeRange();
    expect(service.getLastCandleRange()).toBeNull();
  });

  it('publishes in-bounds ranges across six panes', () => {
    const service = createSyncService();
    const price = createChartStub({ from: 400, to: 499 }, 500);
    const volume = createChartStub({ from: 390, to: 498 }, 500);
    const macd = createChartStub({ from: 390, to: 498 }, 500);
    const rsi = createChartStub({ from: 390, to: 498 }, 500);
    const mfi = createChartStub({ from: 390, to: 498 }, 500);
    const patternPrice = createChartStub({ from: 390, to: 498 }, 500);

    registerStub(service, 's0::price', price);
    registerStub(service, 's0::volume', volume);
    registerStub(service, 's0::macd', macd);
    registerStub(service, 's0::rsi', rsi);
    registerStub(service, 's0::mfi', mfi);
    registerStub(service, 's5::price', patternPrice);

    const published = service.publishInitialSyncFromRegistry([
      's0::price',
      's0::volume',
      's0::macd',
      's0::rsi',
      's0::mfi',
      's5::price',
    ]);

    expect(published).toEqual({ from: 400, to: 499 });
    expectPanesAligned([volume, macd, rsi, mfi, patternPrice], {
      from: 400,
      to: 499,
    });
    expect(price.setVisibleLogicalRange).not.toHaveBeenCalled();
  });

  it('applyPendingViewportCarryToPane restores historical pan via visible time range', () => {
    const service = createSyncService();
    const price = createChartStub({ from: 10, to: 40 }, 100);
    registerStub(service, 's0::price', price);

    service.publishCandleRangeFromPane('s0::price', { from: 10, to: 40 });
    service.captureViewportCarryForIntervalChange();
    service.clearAuthoritativeRange();

    const expectedTimeRange = price.chart.timeScale().getVisibleRange();
    price.setVisibleRange.mockClear();
    price.setVisibleLogicalRange.mockClear();

    expect(service.applyPendingViewportCarryToPane('s0::price', 200)).toBe(
      true,
    );
    expect(price.setVisibleRange).toHaveBeenCalledWith(expectedTimeRange);
    expect(price.setVisibleLogicalRange).not.toHaveBeenCalled();
  });

  it('needsViewportCarryFallback is true when only some panes received carry', () => {
    const service = createSyncService();
    const price = createChartStub({ from: 400, to: 510 }, 500);
    const volume = createChartStub({ from: 400, to: 499 }, 500);
    registerStub(service, 's0::price', price);
    registerStub(service, 's0::volume', volume);

    service.publishCandleRangeFromPane('s0::price', { from: 400, to: 510 });
    service.captureViewportCarryForIntervalChange();
    service.clearAuthoritativeRange();
    service.applyPendingViewportCarryToPane('s0::price', 600);

    expect(
      service.needsViewportCarryFallback(['s0::price', 's0::volume']),
    ).toBe(true);
    expect(service.needsViewportCarryFallback(['s0::price'])).toBe(false);
  });

  it('finishViewportCarryLoad clears pending carry state', () => {
    const service = createSyncService();
    const price = createChartStub({ from: 400, to: 510 }, 500);
    registerStub(service, 's0::price', price);

    service.publishCandleRangeFromPane('s0::price', { from: 400, to: 510 });
    service.captureViewportCarryForIntervalChange();
    service.applyPendingViewportCarryToPane('s0::price', 600);

    expect(service.hasPendingViewportCarry()).toBe(true);
    service.finishViewportCarryLoad();
    expect(service.hasPendingViewportCarry()).toBe(false);
    expect(service.applyViewportCarry(['s0::price'], 600)).toBeNull();
  });

  it('applyPendingViewportCarryToPane applies carry on first pane setData', () => {
    const service = createSyncService();
    const price = createChartStub({ from: 400, to: 510 }, 500);
    const volume = createChartStub({ from: 400, to: 499 }, 500);
    registerStub(service, 's0::price', price);
    registerStub(service, 's0::volume', volume);

    service.publishCandleRangeFromPane('s0::price', { from: 400, to: 510 });
    service.captureViewportCarryForIntervalChange();
    service.clearAuthoritativeRange();
    price.setVisibleLogicalRange.mockClear();
    volume.setVisibleLogicalRange.mockClear();

    expect(service.applyPendingViewportCarryToPane('s0::price', 600)).toBe(
      true,
    );
    expect(price.setVisibleLogicalRange).toHaveBeenCalledWith({
      from: 500,
      to: 610,
    });
    expect(volume.setVisibleLogicalRange).not.toHaveBeenCalled();

    expect(service.applyPendingViewportCarryToPane('s0::price', 600)).toBe(
      true,
    );
    expect(price.setVisibleLogicalRange).toHaveBeenCalledTimes(1);

    expect(service.applyPendingViewportCarryToPane('s0::volume', 600)).toBe(
      true,
    );
    expect(volume.setVisibleLogicalRange).toHaveBeenCalledWith({
      from: 500,
      to: 610,
    });
  });

  it('applyViewportCarry restores live-edge bar offset and span', () => {
    const service = createSyncService();
    const price = createChartStub({ from: 400, to: 510 }, 500);
    const volume = createChartStub({ from: 400, to: 499 }, 500);
    registerStub(service, 's0::price', price);
    registerStub(service, 's0::volume', volume);

    service.publishCandleRangeFromPane('s0::price', { from: 400, to: 510 });
    service.captureViewportCarryForIntervalChange();
    service.clearAuthoritativeRange();
    expect(service.getLastCandleRange()).toBeNull();
    price.setVisibleLogicalRange.mockClear();
    volume.setVisibleLogicalRange.mockClear();

    const applied = service.applyViewportCarry(
      ['s0::price', 's0::volume'],
      600,
    );
    expect(applied).toEqual({ from: 500, to: 610 });
    expectPanesAligned([price, volume], { from: 500, to: 610 });
    price.setVisibleLogicalRange.mockClear();
    expect(service.applyViewportCarry(['s0::price'], 600)).toEqual({
      from: 500,
      to: 610,
    });
    expect(price.setVisibleLogicalRange).toHaveBeenCalledTimes(1);
  });

  it('applyViewportCarry re-applies at settle when carry already applied on setData', () => {
    const service = createSyncService();
    const price = createChartStub({ from: 400, to: 510 }, 500);
    registerStub(service, 's0::price', price);

    service.publishCandleRangeFromPane('s0::price', { from: 400, to: 510 });
    service.captureViewportCarryForIntervalChange();
    service.clearAuthoritativeRange();

    expect(service.applyPendingViewportCarryToPane('s0::price', 600)).toBe(
      true,
    );
    price.setVisibleLogicalRange.mockClear();

    expect(service.needsViewportCarryFallback(['s0::price'])).toBe(false);
    expect(service.applyViewportCarry(['s0::price'], 600)).toEqual({
      from: 500,
      to: 610,
    });
    expect(price.setVisibleLogicalRange).toHaveBeenCalledWith({
      from: 500,
      to: 610,
    });
  });

  it('clearViewportCarry drops pending carry without applying', () => {
    const service = createSyncService();
    const price = createChartStub({ from: 400, to: 510 }, 500);
    registerStub(service, 's0::price', price);
    service.publishCandleRangeFromPane('s0::price', { from: 400, to: 510 });
    service.captureViewportCarryForIntervalChange();
    service.clearViewportCarry();
    expect(service.applyViewportCarry(['s0::price'], 500)).toBeNull();
  });
});
