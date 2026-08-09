// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { AlertPreferences } from '../types/alert.types';
import { PriceCandleMode } from '../types/center-chart.types';

/** Default expanded state for the Recent collapsible section. */
export const DEFAULT_ALERT_RECENT_EXPANDED = true;

export const ALERT_HISTORY_MAX = 10;

/** @todo Wire time-based alert cooldown; eval uses bar open_time dedupe only for now. */
export const DEFAULT_ALERT_COOLDOWN_MS = 0;

/** Default playback volume for a new candle alert (0–1). */
export const DEFAULT_ALERT_VOLUME = 0.75;

/** Default candle series when chart mode is unavailable. */
export const DEFAULT_ALERT_CANDLE_SOURCE = PriceCandleMode.HeikinAshi;

/** Default sound ids for new alerts (distinct per direction). */
export const DEFAULT_ALERT_SOUND_UP_ID = 'tone-01-lumen';
export const DEFAULT_ALERT_SOUND_DOWN_ID = 'tone-02-cobalt';
export const DEFAULT_ALERT_SOUND_FLAT_ID = 'tone-07-pixel';
export const DEFAULT_ALERT_SOUND_REVERSAL_ID = 'tone-10-mirage';

export const DEFAULT_ALERT_SOUND_ID = DEFAULT_ALERT_SOUND_UP_ID;

export const DEFAULT_ALERT_PREFERENCES: AlertPreferences = {
  globalMute: false,
  globalVolume: DEFAULT_ALERT_VOLUME,
  pauseWhenHidden: false,
};

export interface AlertSoundDefinition {
  id: string;
  label: string;
  file: string;
  description: string;
  icon: string;
  tags?: readonly string[];
}

/** Curated alert sounds; files live under `public/sounds/alerts/`. */
export const ALERT_SOUND_CATALOG: readonly AlertSoundDefinition[] = [
  {
    id: 'tone-01-lumen',
    label: 'Tone 01 · Lumen',
    file: 'tone-01-lumen.mp3',
    description: 'Soft high bell, ~0.35s, gentle fade',
    icon: 'ring',
    tags: ['soft', 'bright', 'melodic'],
  },
  {
    id: 'tone-02-cobalt',
    label: 'Tone 02 · Cobalt',
    file: 'tone-02-cobalt.mp3',
    description: 'Low square thud, ~0.3s, heavy body',
    icon: 'block',
    tags: ['low', 'percussive', 'short'],
  },
  {
    id: 'tone-03-prism',
    label: 'Tone 03 · Prism',
    file: 'tone-03-prism.mp3',
    description: 'Bright metallic ping, ~0.15s, mid-high',
    icon: 'spark',
    tags: ['bright', 'percussive', 'short'],
  },
  {
    id: 'tone-04-ember',
    label: 'Tone 04 · Ember',
    file: 'tone-04-ember.mp3',
    description: 'Warm mid tone, ~0.4s, rounded envelope',
    icon: 'dome',
    tags: ['soft', 'melodic'],
  },
  {
    id: 'tone-05-flux',
    label: 'Tone 05 · Flux',
    file: 'tone-05-flux.mp3',
    description: 'Frequency sweep, ~0.35s, rising motion',
    icon: 'wave',
    tags: ['bright', 'noisy'],
  },
  {
    id: 'tone-06-knell',
    label: 'Tone 06 · Knell',
    file: 'tone-06-knell.mp3',
    description: 'Deep gong-like tone, ~0.6s, long decay',
    icon: 'arc',
    tags: ['low', 'melodic'],
  },
  {
    id: 'tone-07-pixel',
    label: 'Tone 07 · Pixel',
    file: 'tone-07-pixel.mp3',
    description: 'Short blip, ~0.08s, sharp attack',
    icon: 'dot',
    tags: ['bright', 'short', 'percussive'],
  },
  {
    id: 'tone-08-haze',
    label: 'Tone 08 · Haze',
    file: 'tone-08-haze.mp3',
    description: 'Airy noise burst, ~0.25s, diffuse texture',
    icon: 'loop',
    tags: ['noisy', 'soft'],
  },
  {
    id: 'tone-09-jolt',
    label: 'Tone 09 · Jolt',
    file: 'tone-09-jolt.mp3',
    description: 'Sharp percussive hit, ~0.2s, dual strike',
    icon: 'pulse',
    tags: ['percussive', 'bright', 'short'],
  },
  {
    id: 'tone-10-mirage',
    label: 'Tone 10 · Mirage',
    file: 'tone-10-mirage.mp3',
    description: 'Two-tone chime, ~0.45s, melodic pair',
    icon: 'star',
    tags: ['melodic', 'bright'],
  },
  {
    id: 'tone-11-grove',
    label: 'Tone 11 · Grove',
    file: 'tone-11-grove.mp3',
    description: 'Mellow knock, ~0.28s, mid-low body',
    icon: 'leaf',
    tags: ['soft', 'low', 'percussive'],
  },
  {
    id: 'tone-12-quartz',
    label: 'Tone 12 · Quartz',
    file: 'tone-12-quartz.mp3',
    description: 'Glassy high tick, ~0.12s, crisp edge',
    icon: 'crystal',
    tags: ['bright', 'short'],
  },
  {
    id: 'tone-13-duet',
    label: 'Tone 13 · Duet',
    file: 'tone-13-duet.mp3',
    description: 'Slow two-note rise, ~0.68s, soft major pair',
    icon: 'twin',
    tags: ['melodic', 'soft', 'slow'],
  },
  {
    id: 'tone-14-dash',
    label: 'Tone 14 · Dash',
    file: 'tone-14-dash.mp3',
    description: 'Fast two-note skip, ~0.26s, light staccato pair',
    icon: 'dash',
    tags: ['melodic', 'bright', 'fast', 'short'],
  },
  {
    id: 'tone-15-harbor',
    label: 'Tone 15 · Harbor',
    file: 'tone-15-harbor.mp3',
    description: 'Slow three-note arpeggio, ~0.88s, gentle climb',
    icon: 'triad',
    tags: ['melodic', 'soft', 'slow'],
  },
  {
    id: 'tone-16-stitch',
    label: 'Tone 16 · Stitch',
    file: 'tone-16-stitch.mp3',
    description: 'Fast three-note run, ~0.32s, crisp melodic line',
    icon: 'stitch',
    tags: ['melodic', 'bright', 'fast'],
  },
  {
    id: 'tone-17-solace',
    label: 'Tone 17 · Solace',
    file: 'tone-17-solace.mp3',
    description: 'Slow three-note fall, ~0.96s, rounded descent',
    icon: 'fall',
    tags: ['melodic', 'soft', 'slow'],
  },
  {
    id: 'tone-18-flourish',
    label: 'Tone 18 · Flourish',
    file: 'tone-18-flourish.mp3',
    description: 'Fast four-note climb, ~0.4s, bright upward phrase',
    icon: 'ladder',
    tags: ['melodic', 'bright', 'fast'],
  },
  {
    id: 'tone-19-cascade',
    label: 'Tone 19 · Cascade',
    file: 'tone-19-cascade.mp3',
    description: 'Slow four-note cascade, ~1.02s, smooth downward line',
    icon: 'cascade',
    tags: ['melodic', 'soft', 'slow'],
  },
  {
    id: 'tone-20-glade',
    label: 'Tone 20 · Glade',
    file: 'tone-20-glade.mp3',
    description: 'Slow octave pair, ~0.76s, open harmonic spacing',
    icon: 'octave',
    tags: ['melodic', 'soft', 'slow'],
  },
  {
    id: 'tone-21-breeze',
    label: 'Tone 21 · Breeze',
    file: 'tone-21-breeze.mp3',
    description: 'Fast fifth pair, ~0.28s, airy two-note jump',
    icon: 'breeze',
    tags: ['melodic', 'bright', 'fast', 'short'],
  },
  {
    id: 'tone-22-orchard',
    label: 'Tone 22 · Orchard',
    file: 'tone-22-orchard.mp3',
    description: 'Slow four-note loop, ~1s, mellow repeating phrase',
    icon: 'orchard',
    tags: ['melodic', 'soft', 'slow'],
  },
  {
    id: 'tone-23-dart',
    label: 'Tone 23 · Dart',
    file: 'tone-23-dart.mp3',
    description: 'Fast three-note staccato, ~0.26s, nimble melodic burst',
    icon: 'dart',
    tags: ['melodic', 'bright', 'fast', 'short'],
  },
  {
    id: 'tone-24-drift',
    label: 'Tone 24 · Drift',
    file: 'tone-24-drift.mp3',
    description: 'Slow two-note drift, ~0.8s, warm descending pair',
    icon: 'drift',
    tags: ['melodic', 'soft', 'slow'],
  },
] as const;

/** Suggested group names for quick setup. */
export const ALERT_GROUP_NAME_PRESETS = [
  'Scalp 3m',
  'Swing 4h',
  'Intraday',
  'Monitor',
] as const;

export const ALERT_GROUP_COLOR_COUNT = 5;

/** OHLC bar count fetched per alert feed subscription. */
export const ALERT_OHLC_LIMIT = 120;

/** Looks up a sound definition by id in the catalog. */
export function alertSoundById(
  soundId: string,
): AlertSoundDefinition | undefined {
  return ALERT_SOUND_CATALOG.find((s) => s.id === soundId);
}

/** Returns the public URL path for the sound file, or null when unknown. */
export function alertSoundUrl(soundId: string): string | null {
  const def = alertSoundById(soundId);
  if (!def) return null;
  return `/sounds/alerts/${def.file}`;
}
