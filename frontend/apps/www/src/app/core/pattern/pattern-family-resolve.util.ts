// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { PatternFamily } from './pattern-family-types.util';

const TWO_BOUNDARY_IDS = new Set([
  'bull_flag',
  'bear_flag',
  'bull_pennant',
  'bear_pennant',
  'ascending_triangle',
  'descending_triangle',
  'symmetrical_triangle',
  'bullish_triangle',
  'bearish_triangle',
  'rectangle_range',
  'bullish_rectangle',
  'bearish_rectangle',
  'rising_wedge',
  'falling_wedge',
  'rising_wedge_reversal',
  'falling_wedge_reversal',
  'bullish_wedge',
  'bearish_wedge',
  'ascending_channel',
  'descending_channel',
  'horizontal_channel',
  'bullish_channel',
  'bearish_channel',
]);

const HORIZONTAL_REVERSAL_IDS = new Set([
  'double_top',
  'double_bottom',
  'triple_top',
  'triple_bottom',
]);

const HS_FAMILY_IDS = new Set([
  'head_and_shoulders',
  'inverse_head_and_shoulders',
]);

const CURVED_IDS = new Set([
  'cup_and_handle',
  'inverted_cup_and_handle',
  'rounding_top',
  'rounding_bottom',
]);

const DIAMOND_IDS = new Set([
  'diamond_top',
  'diamond_bottom',
  'bullish_diamond',
  'bearish_diamond',
]);

/** Maps a canonical pattern id to its drawing family. */
export function resolvePatternFamily(patternId: string): PatternFamily {
  const id = patternId.trim().toLowerCase();
  if (TWO_BOUNDARY_IDS.has(id)) {
    return 'two_boundary';
  }
  if (HORIZONTAL_REVERSAL_IDS.has(id)) {
    return 'horizontal_reversal';
  }
  if (HS_FAMILY_IDS.has(id)) {
    return 'hs_family';
  }
  if (CURVED_IDS.has(id)) {
    return 'curved';
  }
  if (DIAMOND_IDS.has(id)) {
    return 'diamond';
  }
  return 'fallback';
}

/** All canonical pattern ids from pattern_recognition_definitions.md. */
export const CANONICAL_PATTERN_IDS = [
  'head_and_shoulders',
  'inverse_head_and_shoulders',
  'double_top',
  'double_bottom',
  'triple_top',
  'triple_bottom',
  'rounding_top',
  'rounding_bottom',
  'diamond_top',
  'diamond_bottom',
  'bullish_diamond',
  'bearish_diamond',
  'rising_wedge_reversal',
  'falling_wedge_reversal',
  'bull_flag',
  'bear_flag',
  'bull_pennant',
  'bear_pennant',
  'ascending_triangle',
  'descending_triangle',
  'symmetrical_triangle',
  'bullish_triangle',
  'bearish_triangle',
  'rectangle_range',
  'bullish_rectangle',
  'bearish_rectangle',
  'cup_and_handle',
  'inverted_cup_and_handle',
  'rising_wedge',
  'falling_wedge',
  'bullish_wedge',
  'bearish_wedge',
  'ascending_channel',
  'descending_channel',
  'horizontal_channel',
  'bullish_channel',
  'bearish_channel',
] as const;
