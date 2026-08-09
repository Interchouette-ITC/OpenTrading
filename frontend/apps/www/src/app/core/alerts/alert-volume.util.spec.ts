// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  clampAlertVolume,
  formatAlertVolumePercent,
  formatCandleAlertVolumeLabel,
  snapAlertVolume,
  volumeForCandleAlertFire,
} from './alert-volume.util';
import type { CandleSoundAlert } from '../types/alert.types';

describe('alert-volume.util', () => {
  it('clamps invalid values', () => {
    expect(clampAlertVolume(-0.2)).toBe(0);
    expect(clampAlertVolume(1.4)).toBe(1);
    expect(clampAlertVolume(Number.NaN)).toBe(0);
  });

  it('snaps to 5% steps', () => {
    expect(snapAlertVolume(0.73)).toBe(0.75);
    expect(snapAlertVolume(0.72)).toBe(0.7);
  });

  it('formats percent labels', () => {
    expect(formatAlertVolumePercent(0.75)).toBe(75);
    expect(formatAlertVolumePercent(0.5)).toBe(50);
  });

  it('picks per-direction fire volume', () => {
    const alert = {
      volumeUp: 0.4,
      volumeDown: 0.6,
      volumeFlat: 0.2,
      volumeReversal: 0.9,
      soundReversalId: 'tone-10-mirage',
    } as CandleSoundAlert;
    expect(volumeForCandleAlertFire(alert, 'up', false)).toBe(0.4);
    expect(volumeForCandleAlertFire(alert, 'down', false)).toBe(0.6);
    expect(volumeForCandleAlertFire(alert, 'flat', false)).toBe(0.2);
    expect(volumeForCandleAlertFire(alert, 'up', true)).toBe(0.9);
  });

  it('formats list volume labels', () => {
    const alert = {
      playOnUp: true,
      playOnDown: false,
      playOnFlat: true,
      volumeUp: 0.75,
      volumeDown: 0.5,
      volumeFlat: 0.25,
    } as CandleSoundAlert;
    expect(formatCandleAlertVolumeLabel(alert)).toBe('▲75% · ─25%');
  });
});
