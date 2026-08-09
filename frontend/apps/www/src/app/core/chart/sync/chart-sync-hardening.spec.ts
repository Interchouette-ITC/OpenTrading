// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Manual verification protocol (expected commitMode per tick type):
 *
 * | Event              | commitMode          | Viewport change              |
 * |--------------------|---------------------|------------------------------|
 * | Forming tick       | forming_no_scroll   | unchanged                    |
 * | Head roll at tail  | head_roll_hold      | hold tick-start range        |
 * | Bar add at tail    | bar_add_scroll      | [from+1, to+1]               |
 * | Bar shrink         | bar_remove_shift    | [from-drop, to-drop]         |
 * | Bar add off-tail   | forming_no_scroll   | unchanged                    |
 *
 * Checklist: load → 3 ticks → 2 more ticks → pan left → pan to tail → visual grid align.
 */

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
import { chartLoadDiagnostics } from '../load/chart-load-diagnostics';
import { assertAllPanesAligned } from '../sync';

function createSyncService(): ChartTimeScaleSyncService {
  return TestBed.inject(ChartTimeScaleSyncService);
}

function createChartStub(
  visibleRange: { from: number; to: number } | null = null,
  barCount = 1500,
) {
  const setVisibleLogicalRange = vi.fn((next: { from: number; to: number }) => {
    range = next;
    timeRange = logicalRangeToTimeRange(next);
  });
  let range = visibleRange;
  let timeRange = visibleRange ? logicalRangeToTimeRange(visibleRange) : null;
  return {
    setVisibleLogicalRange,
    setLogicalRangeReadback(next: { from: number; to: number }) {
      range = next;
      timeRange = logicalRangeToTimeRange(next);
    },
    chart: {
      timeScale: () => ({
        setVisibleLogicalRange,
        getVisibleLogicalRange: () => range,
        getVisibleRange: () => timeRange,
      }),
    },
    barCount,
  };
}

function logicalRangeToTimeRange(range: { from: number; to: number }): {
  from: number;
  to: number;
} {
  return { from: 1_000_000 + range.from * 60, to: 1_000_000 + range.to * 60 };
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

function registerLayout(
  service: ChartTimeScaleSyncService,
  paneCount: number,
  kinds: readonly string[] = ['volume', 'macd', 'rsi'],
  baseRange = { from: 1421, to: 1499 },
) {
  const stubs: ReturnType<typeof createChartStub>[] = [];
  const paneIds: string[] = [];
  for (let i = 0; i < paneCount; i += 1) {
    const kind = kinds[i % kinds.length];
    const paneId = `section-${i}::${kind}`;
    const stub = createChartStub({ ...baseRange }, 1500);
    registerStub(service, paneId, stub);
    stubs.push(stub);
    paneIds.push(paneId);
  }
  return { stubs, paneIds };
}

function collectPaneRanges(
  stubs: ReturnType<typeof createChartStub>[],
  paneIds: string[],
): Map<string, { from: number; to: number } | null> {
  const map = new Map<string, { from: number; to: number } | null>();
  stubs.forEach((stub, index) => {
    map.set(paneIds[index], stub.chart.timeScale().getVisibleLogicalRange());
  });
  return map;
}

function expectAllStubsGotRange(
  stubs: ReturnType<typeof createChartStub>[],
  expected: { from: number; to: number } | null,
): void {
  if (!expected) {
    for (const stub of stubs) {
      expect(stub.setVisibleLogicalRange).not.toHaveBeenCalled();
    }
    return;
  }
  for (const stub of stubs) {
    expect(stub.chart.timeScale().getVisibleLogicalRange()).toEqual(expected);
  }
}

function flushOneRaf(): void {
  vi.runOnlyPendingTimers();
}

function flushLiveTickCommits(): void {
  for (let i = 0; i < 3; i += 1) {
    flushOneRaf();
  }
}

describe('chart sync hardening', () => {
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
    chartLoadDiagnostics.configure({ enabled: false });
    TestBed.resetTestingModule();
  });

  const paneCounts = [1, 2, 5, 8] as const;
  const startLogical = { from: 1421, to: 1499 };
  const startTime = logicalRangeToTimeRange(startLogical);

  describe.each(paneCounts)('N=%i panes commit-mode matrix', (paneCount) => {
    it('forming tick does not move viewport', () => {
      const service = createSyncService();
      const { stubs } = registerLayout(service, paneCount);
      service.setAuthoritativeCandleRange(startLogical);
      service.setAuthoritativeVisibleTimeRange(startTime);
      stubs.forEach((stub) => stub.setVisibleLogicalRange.mockClear());

      service.commitLiveTickViewport(1500, 1500, 1, 60);

      expectAllStubsGotRange(stubs, startLogical);
    });

    it('head roll holds tick-start range without extending to new tail', () => {
      const service = createSyncService();
      const { stubs } = registerLayout(service, paneCount);
      service.setAuthoritativeCandleRange(startLogical);
      service.setAuthoritativeVisibleTimeRange(startTime);

      const tailTime = logicalRangeToTimeRange({ from: 1422, to: 1500 });
      stubs[0].chart
        .timeScale()
        .setVisibleLogicalRange({ from: 1422, to: 1500 });

      service.commitLiveTickViewport(
        1500,
        1500,
        2,
        60,
        tailTime.to * 1000,
        startTime.to * 1000,
        startLogical,
        startTime,
      );

      expectAllStubsGotRange(stubs, startLogical);
      for (const stub of stubs) {
        const lastCall =
          stub.setVisibleLogicalRange.mock.calls[
            stub.setVisibleLogicalRange.mock.calls.length - 1
          ]?.[0];
        if (lastCall) {
          expect(lastCall).toEqual(startLogical);
          expect(lastCall.to).not.toBe(1500);
        }
      }
    });

    it('bar add at tail extends all panes by one', () => {
      const service = createSyncService();
      const { stubs } = registerLayout(service, paneCount);
      service.setAuthoritativeCandleRange(startLogical);
      service.setAuthoritativeVisibleTimeRange(startTime);

      service.commitLiveTickViewport(
        1499,
        1500,
        3,
        60,
        (1_000_000 + 1500 * 60) * 1000,
        (1_000_000 + 1499 * 60) * 1000,
        startLogical,
        startTime,
      );

      expectAllStubsGotRange(stubs, { from: 1422, to: 1500 });
    });

    it('bar shrink shifts all panes down by drop count', () => {
      const service = createSyncService();
      const { stubs } = registerLayout(service, paneCount);
      service.setAuthoritativeCandleRange(startLogical);
      service.setAuthoritativeVisibleTimeRange(startTime);

      service.commitLiveTickViewport(
        1500,
        1499,
        4,
        60,
        startTime.to * 1000,
        startTime.to * 1000,
        startLogical,
        startTime,
      );

      expectAllStubsGotRange(stubs, { from: 1420, to: 1498 });
    });

    it('bar add off-tail does not scroll viewport', () => {
      const service = createSyncService();
      const offTail = { from: 1000, to: 1200 };
      const { stubs } = registerLayout(
        service,
        paneCount,
        ['volume', 'macd', 'rsi'],
        offTail,
      );
      service.setAuthoritativeCandleRange(offTail);
      service.setAuthoritativeVisibleTimeRange(
        logicalRangeToTimeRange(offTail),
      );
      stubs.forEach((stub) => stub.setVisibleLogicalRange.mockClear());

      service.commitLiveTickViewport(
        1499,
        1500,
        5,
        60,
        (1_000_000 + 1500 * 60) * 1000,
        (1_000_000 + 1499 * 60) * 1000,
        offTail,
        logicalRangeToTimeRange(offTail),
      );

      expectAllStubsGotRange(stubs, offTail);
    });
  });

  it('price-free layout initial publish uses widest registered pane', () => {
    const service = createSyncService();
    const volume = createChartStub({ from: 900, to: 997 }, 1000);
    const macd = createChartStub({ from: 900, to: 999 }, 1000);
    const rsi = createChartStub({ from: 900, to: 995 }, 1000);

    registerStub(service, 'section-0::volume', volume);
    registerStub(service, 'section-1::macd', macd);
    registerStub(service, 'section-2::rsi', rsi);

    const published = service.publishInitialSyncFromRegistry([
      'section-0::volume',
      'section-1::macd',
      'section-2::rsi',
    ]);

    expect(published).toEqual({ from: 900, to: 999 });
    expect(volume.setVisibleLogicalRange).toHaveBeenCalledWith({
      from: 900,
      to: 999,
    });
    expect(rsi.setVisibleLogicalRange).toHaveBeenCalledWith({
      from: 900,
      to: 999,
    });
    expect(macd.setVisibleLogicalRange).not.toHaveBeenCalled();
  });

  it.each([2, 5, 8] as const)(
    'pan on one pane propagates identical range to all %i panes without price',
    (paneCount) => {
      const service = createSyncService();
      const { stubs, paneIds } = registerLayout(service, paneCount, [
        'volume',
        'macd',
        'rsi',
      ]);
      const sourceIndex = Math.min(2, paneCount - 1);
      const sourceId = paneIds[sourceIndex];

      service.onVisibleLogicalRangeChange(sourceId, { from: 500, to: 800 });
      stubs[sourceIndex].setLogicalRangeReadback({ from: 500, to: 800 });

      const expected = { from: 500, to: 800 };
      stubs.forEach((stub, index) => {
        if (index === sourceIndex) {
          expect(stub.setVisibleLogicalRange).not.toHaveBeenCalled();
        } else {
          expect(stub.setVisibleLogicalRange).toHaveBeenCalledWith(expected);
        }
      });
      assertAllPanesAligned(collectPaneRanges(stubs, paneIds));
    },
  );

  it('live tick barrier commits only after all panes report', () => {
    const service = createSyncService();
    const { stubs, paneIds } = registerLayout(service, 3);
    service.setAuthoritativeCandleRange(startLogical);
    service.setAuthoritativeVisibleTimeRange(startTime);
    stubs.forEach((stub) => stub.setVisibleLogicalRange.mockClear());

    const tailMs = (1_000_000 + 1500 * 60) * 1000;
    const prevTailMs = (1_000_000 + 1499 * 60) * 1000;
    service.beginLiveTick(9, 1499, 1500, tailMs, prevTailMs, 60);
    service.notifyLiveDataApplied(paneIds[0], 9);
    service.notifyLiveDataApplied(paneIds[1], 9);
    flushOneRaf();

    for (const stub of stubs) {
      expect(stub.setVisibleLogicalRange).not.toHaveBeenCalled();
    }

    service.notifyLiveDataApplied(paneIds[2], 9);
    flushLiveTickCommits();

    expectAllStubsGotRange(stubs, { from: 1422, to: 1500 });
  });

  it('barrier force commit logs after max attempts', () => {
    chartLoadDiagnostics.configure({ enabled: true });
    const logSpy = vi.spyOn(chartLoadDiagnostics, 'log');
    const service = createSyncService();
    const { paneIds } = registerLayout(service, 3);
    service.setAuthoritativeCandleRange(startLogical);
    service.setAuthoritativeVisibleTimeRange(startTime);

    service.beginLiveTick(10, 1500, 1500, 2_000_000, 2_000_000, 60);
    service.notifyLiveDataApplied(paneIds[0], 10);

    for (let i = 0; i < 20; i += 1) {
      flushOneRaf();
    }

    expect(logSpy).toHaveBeenCalledWith(
      'live_tick_barrier_force_commit',
      expect.objectContaining({ tickId: 10 }),
    );
    logSpy.mockRestore();
  });

  it('assertAllPanesAligned throws on misaligned panes', () => {
    const map = new Map<string, { from: number; to: number } | null>([
      ['a', { from: 1, to: 10 }],
      ['b', { from: 1, to: 9 }],
    ]);
    expect(() => assertAllPanesAligned(map)).toThrow(/misaligned/);
  });
});
