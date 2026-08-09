// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { ReversalPatternId } from '../types/alert.types';
import {
  REVERSAL_KIND_BEARISH_ENGULFING,
  REVERSAL_KIND_BULLISH_ENGULFING,
  REVERSAL_KIND_HAMMER,
  REVERSAL_KIND_SHOOTING_STAR,
  type ReversalKindCode,
} from '../pattern/reversal.util';

export interface ReversalPatternDefinition {
  id: ReversalPatternId;
  label: string;
  shortLabel: string;
  hint: string;
  /** CSS modifier for the pattern card accent. */
  accent: 'bull' | 'bear' | 'neutral';
}

export const REVERSAL_PATTERN_CATALOG: readonly ReversalPatternDefinition[] = [
  {
    id: 'engulfing',
    label: 'Engulfing',
    shortLabel: 'Engulf',
    hint: 'A big candle body fully wraps the previous bar — classic trend pause or flip.',
    accent: 'bull',
  },
  {
    id: 'hammer',
    label: 'Hammer & shooting star',
    shortLabel: 'Wick',
    hint: 'Long wick on one side with a small body — hammer below, shooting star above.',
    accent: 'neutral',
  },
  {
    id: 'doji',
    label: 'Doji',
    shortLabel: 'Doji',
    hint: 'Open and close almost equal — indecision after a move.',
    accent: 'neutral',
  },
] as const;

const KIND_LABELS: Record<ReversalKindCode, string> = {
  0: 'None',
  1: 'Bullish engulfing',
  2: 'Bearish engulfing',
  3: 'Hammer',
  4: 'Shooting star',
  5: 'Doji',
};

/** Reversal kind label. */
export function reversalKindLabel(code: ReversalKindCode): string {
  return KIND_LABELS[code] ?? 'Reversal';
}

/** Describe reversal patterns. */
export function describeReversalPatterns(
  patterns: readonly ReversalPatternId[],
): string {
  if (patterns.length === 0) {
    return '';
  }
  const labels = patterns.map((id) => {
    const entry = REVERSAL_PATTERN_CATALOG.find((p) => p.id === id);
    return entry?.shortLabel ?? id;
  });
  return labels.join(' · ');
}

/** Whether is bullish reversal code. */
export function isBullishReversalCode(code: ReversalKindCode): boolean {
  return (
    code === REVERSAL_KIND_BULLISH_ENGULFING || code === REVERSAL_KIND_HAMMER
  );
}

/** Whether is bearish reversal code. */
export function isBearishReversalCode(code: ReversalKindCode): boolean {
  return (
    code === REVERSAL_KIND_BEARISH_ENGULFING ||
    code === REVERSAL_KIND_SHOOTING_STAR
  );
}
