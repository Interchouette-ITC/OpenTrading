// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chartLoadDiagnostics } from './chart-load-diagnostics';

describe('chartLoadDiagnostics', () => {
  beforeEach(() => {
    chartLoadDiagnostics.configure({ enabled: false });
    vi.spyOn(console, 'log').mockImplementation(vi.fn());
    vi.spyOn(console, 'warn').mockImplementation(vi.fn());
  });

  afterEach(() => {
    chartLoadDiagnostics.configure({ enabled: false });
    vi.restoreAllMocks();
  });

  it('does not record events when debug is disabled', () => {
    chartLoadDiagnostics.beginLoad({
      symbol: 'BTCUSDT',
      exchangeId: 1,
      interval: '4h',
      loadKey: 'BTCUSDT:1:4h',
      effectGeneration: 1,
    });
    expect(chartLoadDiagnostics.dumpObject().events).toHaveLength(0);
  });

  it('fails when sync resumes more than once during load', () => {
    chartLoadDiagnostics.configure({ enabled: true });
    chartLoadDiagnostics.beginLoad({
      symbol: 'BTCUSDT',
      exchangeId: 1,
      interval: '4h',
      loadKey: 'BTCUSDT:1:4h',
      effectGeneration: 1,
    });
    chartLoadDiagnostics.log('load_commit', { commitCount: 1 });
    chartLoadDiagnostics.log('sync_resume', { syncPaused: false });
    chartLoadDiagnostics.log('sync_resume', { syncPaused: false });
    chartLoadDiagnostics.log('load_settled', {});
    chartLoadDiagnostics.endLoad({ source: 'ws' });

    const dump = chartLoadDiagnostics.dumpObject();
    expect(dump.failed).toBe(true);
    expect(dump.cause).toBe('multiple_sync_resume');
  });

  it('passes when load settles with a single sync_resume', () => {
    chartLoadDiagnostics.configure({ enabled: true });
    chartLoadDiagnostics.beginLoad({
      symbol: 'BTCUSDT',
      exchangeId: 1,
      interval: '4h',
      loadKey: 'BTCUSDT:1:4h',
      effectGeneration: 1,
    });
    chartLoadDiagnostics.log('load_commit', { commitCount: 1 });
    chartLoadDiagnostics.log('sync_resume', { syncPaused: false });
    chartLoadDiagnostics.log('load_settled', {
      paneSnapshots: [
        {
          paneId: 's0::price',
          candleCount: 100,
          seriesLength: 100,
          logicalRange: { from: 0, to: 99 },
          timeRange: null,
        },
      ],
    });
    chartLoadDiagnostics.endLoad({ source: 'ws' });

    const dump = chartLoadDiagnostics.dumpObject();
    expect(dump.failed).toBe(false);
    expect(dump.cause).toBeNull();
  });

  it('fails when initial load commits more than once', () => {
    chartLoadDiagnostics.configure({ enabled: true });
    chartLoadDiagnostics.beginLoad({
      symbol: 'BTCUSDT',
      exchangeId: 1,
      interval: '4h',
      loadKey: 'BTCUSDT:1:4h',
      effectGeneration: 1,
    });
    chartLoadDiagnostics.log('load_commit', { commitCount: 1 });
    chartLoadDiagnostics.log('load_commit', { commitCount: 2 });
    chartLoadDiagnostics.log('sync_resume', { syncPaused: false });
    chartLoadDiagnostics.log('load_settled', {});
    chartLoadDiagnostics.endLoad({ source: 'ws' });

    const dump = chartLoadDiagnostics.dumpObject();
    expect(dump.failed).toBe(true);
    expect(dump.cause).toBe('multiple_load_commit');
  });

  it('fails when load never reaches settled barrier', () => {
    chartLoadDiagnostics.configure({ enabled: true });
    chartLoadDiagnostics.beginLoad({
      symbol: 'BTCUSDT',
      exchangeId: 1,
      interval: '4h',
      loadKey: 'BTCUSDT:1:4h',
      effectGeneration: 1,
    });
    chartLoadDiagnostics.log('load_commit', { commitCount: 1 });
    chartLoadDiagnostics.log('sync_resume', { syncPaused: false });
    chartLoadDiagnostics.endLoad({ source: 'ws' });

    const dump = chartLoadDiagnostics.dumpObject();
    expect(dump.failed).toBe(true);
    expect(dump.cause).toBe('load_not_settled');
  });
});
