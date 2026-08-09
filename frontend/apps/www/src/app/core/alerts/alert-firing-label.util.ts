// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { reversalKindLabel } from '../constants/alert-reversal.constants';
import type { AlertFiringRecord, AlertAudioSkipReason } from '../types/alert.types';
import type { ReversalKindCode } from '../pattern/reversal.util';
import type { CandleDirection } from '../chart/price/candle-close.util';
import {
  formatBarFireMeta,
  formatBarOpenTime,
  firingLatencyAfterBarCloseMs,
  formatFireLatencyLabel,
} from './alert-bar-time.util';

export interface FiringHistoryView {
  direction: CandleDirection | null;
  directionLabel: string;
  interval: string | null;
  reversalLabel: string | null;
  hasFilters: boolean;
  relativeTime: string;
  absoluteTime: string;
  closedBarOpenTime: number | null;
  barTimeLabel: string | null;
  fireLatencyLabel: string | null;
  barFireMeta: string | null;
  audioStatusLabel: string | null;
}

const DIRECTION_LABELS: Record<CandleDirection, string> = {
  up: 'Green close',
  down: 'Red close',
  flat: 'Flat close',
};

/** Short label when audio did not play for a history row. */
export function formatAudioStatusLabel(
  payload: AlertFiringRecord['payload'],
): string | null {
  if (payload?.audioPlayed === true) {
    return null;
  }
  if (payload?.audioPlayed !== false) {
    return null;
  }
  return audioSkipReasonLabel(payload.audioSkipReason) ?? 'Silent';
}

function audioSkipReasonLabel(reason?: AlertAudioSkipReason): string | null {
  switch (reason) {
    case 'muted':
      return 'Silent — muted';
    case 'tab_hidden':
      return 'Silent — tab hidden';
    case 'audio_locked':
      return 'Silent — sounds locked';
    case 'missing_sound':
      return 'Silent — sound missing';
    case 'play_failed':
      return 'Silent — play failed';
    default:
      return null;
  }
}

/** Formats ISO timestamp as a short relative label. */
export function formatFiringRelativeTime(
  iso: string,
  nowMs = Date.now(),
): string {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return '—';
  const deltaSec = Math.max(0, Math.floor((nowMs - then) / 1000));
  if (deltaSec < 60) return 'just now';
  if (deltaSec < 3600) {
    const mins = Math.floor(deltaSec / 60);
    return `${mins}m ago`;
  }
  if (deltaSec < 86_400) {
    const hours = Math.floor(deltaSec / 3600);
    const mins = Math.floor((deltaSec % 3600) / 60);
    if (mins === 0) return `${hours}h ago`;
    return `${hours}h ${mins}m ago`;
  }
  const days = Math.floor(deltaSec / 86_400);
  return `${days}d ago`;
}

/** Formats firing absolute time. */
export function formatFiringAbsoluteTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return '—';
  }
}

/** Most recent history row for an alert, if any. */
export function findLastFiringForAlert(
  history: readonly AlertFiringRecord[],
  alertId: string,
): AlertFiringRecord | undefined {
  return history.find((entry) => entry.alertId === alertId);
}

/** Firing history view. */
export function firingHistoryView(
  entry: AlertFiringRecord,
  nowMs = Date.now(),
): FiringHistoryView {
  const payload = entry.payload;
  const direction = payload?.direction ?? null;
  const closedBarOpenTime = payload?.closedBarOpenTime ?? null;
  const interval = payload?.interval ?? null;
  const fireLatencyMs =
    closedBarOpenTime != null && interval
      ? firingLatencyAfterBarCloseMs(entry.firedAt, closedBarOpenTime, interval)
      : null;
  return {
    direction,
    directionLabel: direction ? DIRECTION_LABELS[direction] : 'Alert fired',
    interval,
    reversalLabel: payload?.reversalKind
      ? reversalKindLabel(payload.reversalKind as ReversalKindCode)
      : null,
    hasFilters: payload?.filtersPassed === true,
    relativeTime: formatFiringRelativeTime(entry.firedAt, nowMs),
    absoluteTime: formatFiringAbsoluteTime(entry.firedAt),
    closedBarOpenTime,
    barTimeLabel:
      closedBarOpenTime != null ? formatBarOpenTime(closedBarOpenTime) : null,
    fireLatencyLabel: formatFireLatencyLabel(fireLatencyMs),
    barFireMeta:
      closedBarOpenTime != null
        ? formatBarFireMeta(
            closedBarOpenTime,
            entry.firedAt,
            interval ?? undefined,
          )
        : null,
    audioStatusLabel: formatAudioStatusLabel(payload),
  };
}
