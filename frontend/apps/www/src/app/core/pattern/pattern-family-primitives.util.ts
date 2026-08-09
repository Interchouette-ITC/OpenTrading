// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../chart/load/chart.service';
import type { DetectedPattern } from '../ai/llm-chat.service';
import type { PatternTrendlineOverlay } from './pattern-recognition.service';
import type { PatternBarViewport } from './pattern-chart-time.util';
import { patternExitStructurePrice } from './pattern-exit-point.util';
import {
  collectLineEndpoints,
  dedupeEndpoints,
  labelMatchesRole,
  resolveBarIndex,
} from './pattern-family-endpoints.util';
import { resolvePatternFamily } from './pattern-family-resolve.util';
import { inferReversalSwings } from './pattern-family-reversal.util';
import type {
  FamilyPrimitive,
  PatternFamily,
} from './pattern-family-types.util';

function inferHsSwings(
  pattern: DetectedPattern,
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
): FamilyPrimitive[] {
  const inverse = pattern.id === 'inverse_head_and_shoulders';
  const labeled: FamilyPrimitive[] = [];
  for (const role of ['left_shoulder', 'head', 'right_shoulder'] as const) {
    const endpoint = collectLineEndpoints(pattern).find((candidate) =>
      labelMatchesRole(candidate.label, role),
    );
    if (endpoint) {
      const barIndex = resolveBarIndex(endpoint.barIndex, candles, viewport);
      labeled.push({
        kind: 'swing_marker',
        barIndex,
        price: endpoint.price,
        label: role.replace('_', ' '),
      });
    }
  }
  if (labeled.length === 3) {
    return labeled.sort((a, b) => a.barIndex - b.barIndex);
  }

  const endpoints = dedupeEndpoints(collectLineEndpoints(pattern));
  if (endpoints.length < 3) {
    return labeled;
  }
  const resolved = endpoints
    .map((endpoint) => ({
      barIndex: resolveBarIndex(endpoint.barIndex, candles, viewport),
      price: endpoint.price,
      label: endpoint.label,
    }))
    .sort((a, b) => a.barIndex - b.barIndex);

  if (resolved.length < 3) {
    return labeled;
  }

  const left = resolved[0];
  const right = resolved[resolved.length - 1];
  const middleCandidates = resolved.slice(1, -1);
  const head = middleCandidates.reduce((best, current) => {
    if (inverse) {
      return current.price < best.price ? current : best;
    }
    return current.price > best.price ? current : best;
  }, middleCandidates[0]);

  return [
    {
      kind: 'swing_marker',
      barIndex: left.barIndex,
      price: left.price,
      label: 'left shoulder',
    },
    {
      kind: 'swing_marker',
      barIndex: head.barIndex,
      price: head.price,
      label: 'head',
    },
    {
      kind: 'swing_marker',
      barIndex: right.barIndex,
      price: right.price,
      label: 'right shoulder',
    },
  ];
}

/** Estimates drawable family primitives from pattern JSON without candle data. */
export function countFamilyPrimitivesFromPattern(
  pattern: DetectedPattern,
): number {
  const family = resolvePatternFamily(pattern.id);
  if (family === 'hs_family') {
    const labeledSwings = ['left_shoulder', 'head', 'right_shoulder'].filter(
      (role) =>
        collectLineEndpoints(pattern).some((endpoint) =>
          labelMatchesRole(
            endpoint.label,
            role as 'left_shoulder' | 'head' | 'right_shoulder',
          ),
        ),
    ).length;
    if (labeledSwings >= 3) {
      return 3;
    }
    return collectLineEndpoints(pattern).length >= 3 ? 3 : 0;
  }
  if (family === 'horizontal_reversal') {
    return patternExitStructurePrice(pattern) != null ? 1 : 0;
  }
  return 0;
}

/** Returns extra overlay primitives for a pattern family after shape-line snap. */
export function deriveFamilyPrimitives(
  pattern: DetectedPattern,
  family: PatternFamily,
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
  _shapeLines?: PatternTrendlineOverlay[],
): FamilyPrimitive[] {
  void _shapeLines;
  switch (family) {
    case 'hs_family':
      return inferHsSwings(pattern, candles, viewport);
    case 'horizontal_reversal':
      return candles.length > 0
        ? inferReversalSwings(pattern, candles, viewport)
        : [];
    default:
      return [];
  }
}
