// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  findLastFiringForAlert,
  firingHistoryView,
  formatAudioStatusLabel,
  formatFiringRelativeTime,
} from './alert-firing-label.util';

describe('alert-firing-label.util', () => {
  it('formats relative times', () => {
    const now = Date.parse('2026-01-01T12:00:00.000Z');
    expect(formatFiringRelativeTime('2026-01-01T11:59:30.000Z', now)).toBe(
      'just now',
    );
    expect(formatFiringRelativeTime('2026-01-01T11:30:00.000Z', now)).toBe(
      '30m ago',
    );
    expect(formatFiringRelativeTime('2026-01-01T10:15:00.000Z', now)).toBe(
      '1h 45m ago',
    );
    expect(formatFiringRelativeTime('2026-01-01T10:00:00.000Z', now)).toBe(
      '2h ago',
    );
  });

  it('finds the latest firing row for an alert id', () => {
    const history = [
      {
        id: 'h-new',
        alertId: 'a1',
        firedAt: '2026-01-01T12:00:00.000Z',
        symbol: 'BTCUSDT',
        summary: 'newest',
      },
      {
        id: 'h-old',
        alertId: 'a1',
        firedAt: '2026-01-01T11:00:00.000Z',
        symbol: 'BTCUSDT',
        summary: 'older',
      },
      {
        id: 'h-other',
        alertId: 'a2',
        firedAt: '2026-01-01T12:30:00.000Z',
        symbol: 'ETHUSDT',
        summary: 'other alert',
      },
    ];
    expect(findLastFiringForAlert(history, 'a1')?.summary).toBe('newest');
    expect(findLastFiringForAlert(history, 'missing')).toBeUndefined();
  });

  it('builds history view with direction and reversal', () => {
    const view = firingHistoryView(
      {
        id: 'h1',
        alertId: 'a1',
        firedAt: '2026-01-01T12:00:00.000Z',
        symbol: 'BTCUSDT',
        summary: '3m candle closed up · Bullish engulfing',
        payload: {
          direction: 'up',
          interval: '3m',
          reversalKind: 1,
          filtersPassed: true,
        },
      },
      Date.parse('2026-01-01T12:01:00.000Z'),
    );
    expect(view.directionLabel).toBe('Green close');
    expect(view.interval).toBe('3m');
    expect(view.reversalLabel).toBe('Bullish engulfing');
    expect(view.hasFilters).toBe(true);
    expect(view.relativeTime).toBe('1m ago');
  });

  it('includes bar time and fire latency in history view', () => {
    const openTime = Date.parse('2026-07-15T01:44:00.000Z');
    const firedAt = new Date(openTime + 60_000 + 800).toISOString();
    const view = firingHistoryView({
      id: 'h1',
      alertId: 'a1',
      firedAt,
      symbol: 'XMRUSDT',
      summary: '1m regular candle closed down',
      payload: {
        direction: 'down',
        interval: '1m',
        closedBarOpenTime: openTime,
      },
    });
    expect(view.barTimeLabel).toBeTruthy();
    expect(view.fireLatencyLabel).toBe('fired +0.8s');
    expect(view.barFireMeta).toContain('Bar');
    expect(view.barFireMeta).toContain('fired +0.8s');
  });

  it('shows silent label when audio did not play', () => {
    expect(
      formatAudioStatusLabel({ audioPlayed: false, audioSkipReason: 'muted' }),
    ).toBe('Silent — muted');
    const view = firingHistoryView({
      id: 'h1',
      alertId: 'a1',
      firedAt: '2026-01-01T12:00:00.000Z',
      symbol: 'BTCUSDT',
      summary: 'fired',
      payload: { audioPlayed: true },
    });
    expect(view.audioStatusLabel).toBeNull();
  });
});
