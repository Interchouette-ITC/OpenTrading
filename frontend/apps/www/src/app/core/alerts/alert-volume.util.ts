// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { DEFAULT_ALERT_VOLUME } from '../constants/alert.constants';
import type { CandleSoundAlert } from '../types/alert.types';

/** Step size for alert volume range inputs (5%). */
export const ALERT_VOLUME_STEP = 0.05;

/** Tick values for volume slider datalists. */
export const ALERT_VOLUME_TICKS: readonly number[] = [
  0, 0.25, 0.5, 0.75, 1,
] as const;

/** Clamps a volume scalar to [0, 1]. */
export function clampAlertVolume(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** Rounds a volume scalar to the nearest slider step. */
export function snapAlertVolume(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return DEFAULT_ALERT_VOLUME;
  const percent = Math.round(clampAlertVolume(n) * 100);
  const stepPercent = ALERT_VOLUME_STEP * 100;
  const snappedPercent = Math.round(percent / stepPercent) * stepPercent;
  return clampAlertVolume(snappedPercent / 100);
}

/** Formats volume as an integer percent for UI labels. */
export function formatAlertVolumePercent(volume: number): number {
  return Math.round(clampAlertVolume(volume) * 100);
}

export interface CandleSoundVolumeFields {
  volumeUp: number;
  volumeDown: number;
  volumeFlat: number;
  volumeReversal?: number;
}

/** Normalizes per-direction volumes on a candle alert. */
export function normalizeCandleSoundVolumes(
  alert: Pick<
    CandleSoundAlert,
    | 'volumeUp'
    | 'volumeDown'
    | 'volumeFlat'
    | 'volumeReversal'
    | 'soundReversalId'
  >,
): CandleSoundVolumeFields {
  const fallback = DEFAULT_ALERT_VOLUME;
  const volumes: CandleSoundVolumeFields = {
    volumeUp: snapAlertVolume(alert.volumeUp ?? fallback),
    volumeDown: snapAlertVolume(alert.volumeDown ?? fallback),
    volumeFlat: snapAlertVolume(alert.volumeFlat ?? fallback),
  };
  if (alert.soundReversalId) {
    volumes.volumeReversal = snapAlertVolume(alert.volumeReversal ?? fallback);
  }
  return volumes;
}

/** Volume for a closed-bar direction or reversal override. */
export function volumeForCandleAlertFire(
  alert: CandleSoundAlert,
  direction: 'up' | 'down' | 'flat',
  reversalOverride: boolean,
): number {
  if (reversalOverride && alert.soundReversalId) {
    return snapAlertVolume(alert.volumeReversal ?? DEFAULT_ALERT_VOLUME);
  }
  if (direction === 'up') return snapAlertVolume(alert.volumeUp);
  if (direction === 'down') return snapAlertVolume(alert.volumeDown);
  return snapAlertVolume(alert.volumeFlat);
}

/** Compact volume label for alert list rows. */
export function formatCandleAlertVolumeLabel(alert: CandleSoundAlert): string {
  const parts: string[] = [];
  if (alert.playOnUp) {
    parts.push(`▲${formatAlertVolumePercent(alert.volumeUp)}%`);
  }
  if (alert.playOnDown) {
    parts.push(`▼${formatAlertVolumePercent(alert.volumeDown)}%`);
  }
  if (alert.playOnFlat) {
    parts.push(`─${formatAlertVolumePercent(alert.volumeFlat)}%`);
  }
  if (alert.soundReversalId && (alert.reversalPatterns?.length ?? 0) > 0) {
    parts.push(
      `↺${formatAlertVolumePercent(alert.volumeReversal ?? DEFAULT_ALERT_VOLUME)}%`,
    );
  }
  return parts.length > 0 ? parts.join(' · ') : '—';
}
