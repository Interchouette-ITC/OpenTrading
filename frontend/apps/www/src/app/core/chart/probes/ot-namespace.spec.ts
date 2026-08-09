// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import debug from 'debug';
import { chartLoadDiagnostics } from '../load/chart-load-diagnostics';
import { chartProbeEventGroup } from './event-groups';
import {
  disableOtVerbose,
  enableOtVerbose,
  isOtVerboseEnabled,
} from './ot-logger';
import { otHelpText } from './ot-namespace';

describe('chart probes / diagnostics console', () => {
  let previousDebugLog: typeof debug.log;

  beforeEach(() => {
    previousDebugLog = debug.log;
    chartLoadDiagnostics.configure({ enabled: false });
    disableOtVerbose();
    vi.spyOn(console, 'log').mockImplementation(vi.fn());
    vi.spyOn(console, 'warn').mockImplementation(vi.fn());
  });

  afterEach(() => {
    debug.log = previousDebugLog;
    chartLoadDiagnostics.configure({ enabled: false });
    disableOtVerbose();
    vi.restoreAllMocks();
  });

  it('uses a stable loadId without wall-clock', () => {
    chartLoadDiagnostics.configure({ enabled: true });
    const loadId = chartLoadDiagnostics.beginLoad({
      symbol: 'BTCUSDT',
      exchangeId: 1,
      interval: '4h',
      loadKey: 'BTCUSDT:1:4h',
      effectGeneration: 1,
    });
    expect(loadId).toMatch(/^BTCUSDT:1:4h:g\d+$/);
    expect(loadId).not.toMatch(/:\d{10,}$/);
  });

  it('records seq and eventOrder on dump', () => {
    chartLoadDiagnostics.configure({ enabled: true });
    chartLoadDiagnostics.beginLoad({
      symbol: 'BTCUSDT',
      exchangeId: 1,
      interval: '4h',
      loadKey: 'BTCUSDT:1:4h',
      effectGeneration: 1,
    });
    chartLoadDiagnostics.log('load_commit', { commitCount: 1 });
    chartLoadDiagnostics.log('sync_resume', {});
    chartLoadDiagnostics.log('load_settled', { settleAttemptCount: 2 });

    const dump = chartLoadDiagnostics.dumpObject();
    expect(dump.eventOrder).toEqual([
      'load_start',
      'load_commit',
      'sync_resume',
      'load_settled',
    ]);
    expect(dump.events.map((e) => e.seq)).toEqual([1, 2, 3, 4]);
  });

  it('stays quiet on the console when enabled but not verbose', () => {
    const debugLog = vi.fn();
    debug.log = debugLog;
    chartLoadDiagnostics.configure({ enabled: true, verbose: false });
    expect(isOtVerboseEnabled()).toBe(false);
    chartLoadDiagnostics.beginLoad({
      symbol: 'BTCUSDT',
      exchangeId: 1,
      interval: '4h',
      loadKey: 'BTCUSDT:1:4h',
      effectGeneration: 1,
    });
    chartLoadDiagnostics.log('load_commit', { commitCount: 1 });
    chartLoadDiagnostics.log('sync_resume', {});
    chartLoadDiagnostics.log('load_settled', {});
    chartLoadDiagnostics.endLoad({ source: 'ws', candleCount: 10 });

    expect(debugLog).not.toHaveBeenCalled();
    expect(console.warn).not.toHaveBeenCalled();
  });

  it('enables ot:* namespaces when verbose and logs via console', () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    chartLoadDiagnostics.configure({ enabled: true, verbose: true });
    expect(isOtVerboseEnabled()).toBe(true);
    chartLoadDiagnostics.beginLoad({
      symbol: 'BTCUSDT',
      exchangeId: 1,
      interval: '4h',
      loadKey: 'BTCUSDT:1:4h',
      effectGeneration: 1,
    });
    chartLoadDiagnostics.log('load_commit', { commitCount: 1 });

    expect(logSpy).toHaveBeenCalled();
    const first = String(logSpy.mock.calls[0]?.[0] ?? '');
    expect(first).toMatch(/\[ot:/);
  });

  it('warns on FAIL when enabled but not verbose', () => {
    chartLoadDiagnostics.configure({ enabled: true, verbose: false });
    chartLoadDiagnostics.beginLoad({
      symbol: 'BTCUSDT',
      exchangeId: 1,
      interval: '4h',
      loadKey: 'BTCUSDT:1:4h',
      effectGeneration: 1,
    });
    chartLoadDiagnostics.log('load_commit', { commitCount: 1 });
    chartLoadDiagnostics.log('sync_resume', {});
    chartLoadDiagnostics.endLoad({ source: 'ws' });

    expect(console.warn).toHaveBeenCalled();
    const warnArg = vi.mocked(console.warn).mock.calls[0]?.[0];
    expect(String(warnArg)).toContain('[ot:load]');
    expect(String(warnArg)).toContain('FAIL');
  });

  it('enableOtVerbose / disableOtVerbose toggle namespaces', () => {
    disableOtVerbose();
    expect(isOtVerboseEnabled()).toBe(false);
    enableOtVerbose();
    expect(isOtVerboseEnabled()).toBe(true);
    disableOtVerbose();
    expect(isOtVerboseEnabled()).toBe(false);
  });

  it('installs window.__ot with help text and dump()', () => {
    chartLoadDiagnostics.configure({ enabled: true });
    const w = window as unknown as {
      __ot?: { help: () => string; dump: () => string };
    };
    expect(w.__ot).toBeDefined();
    const ot = w.__ot;
    expect(ot).toBeTruthy();
    if (!ot) {
      return;
    }
    expect(ot.help()).toContain('window.__ot');
    expect(ot.help()).toContain("localStorage.debug = 'ot:*'");
    expect(otHelpText()).toContain('__ot.dump()');
    expect(otHelpText()).not.toContain('Aliases:');
    expect(ot.dump()).toBeTypeOf('string');
  });

  it('maps events into load/sync/viewport/paint groups', () => {
    expect(chartProbeEventGroup('load_settled')).toBe('load');
    expect(chartProbeEventGroup('sync_resume')).toBe('sync');
    expect(chartProbeEventGroup('sync_viewport_carry_live_edge')).toBe('sync');
    expect(chartProbeEventGroup('sync_viewport_carry_time')).toBe('sync');
    expect(chartProbeEventGroup('viewport_interaction')).toBe('viewport');
    expect(chartProbeEventGroup('candle_paint_seal')).toBe('paint');
  });

  it('help text documents priceLock probe', () => {
    expect(otHelpText()).toContain('__ot.priceLock()');
    expect(otHelpText()).toContain('__ot.togglePriceLock()');
    expect(otHelpText()).toContain('__ot.paneY');
  });
});
