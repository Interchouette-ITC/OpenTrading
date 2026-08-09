// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../chart/load/chart.service';
import type { DetectedPattern } from '../ai/llm-chat.service';
import type { PatternBarViewport } from './pattern-chart-time.util';
import { resolvePatternBarIndex } from './pattern-chart-time.util';

export interface EndpointCandidate {
  barIndex: number;
  price: number;
  label?: string;
}

/** Normalize label. */
export function normalizeLabel(label: string | undefined): string {
  return (label ?? '').toLowerCase();
}

/** Label matches role. */
export function labelMatchesRole(
  label: string | undefined,
  role: 'left_shoulder' | 'head' | 'right_shoulder',
): boolean {
  const normalized = normalizeLabel(label);
  if (role === 'head') {
    return normalized.includes('head') && !normalized.includes('shoulder');
  }
  if (role === 'left_shoulder') {
    return normalized.includes('left') && normalized.includes('shoulder');
  }
  return normalized.includes('right') && normalized.includes('shoulder');
}

/** Collect line endpoints. */
export function collectLineEndpoints(pattern: DetectedPattern): EndpointCandidate[] {
  const out: EndpointCandidate[] = [];
  for (const line of pattern.lines ?? []) {
    const fromTime = line.fromTime;
    const fromPrice = line.fromPrice;
    const toTime = line.toTime;
    const toPrice = line.toPrice;
    if (fromTime != null && fromPrice != null) {
      out.push({
        barIndex: fromTime,
        price: fromPrice,
        label: line.label,
      });
    }
    if (toTime != null && toPrice != null) {
      out.push({
        barIndex: toTime,
        price: toPrice,
        label: line.label,
      });
    }
  }
  return out;
}

/** Dedupe endpoints. */
export function dedupeEndpoints(candidates: EndpointCandidate[]): EndpointCandidate[] {
  const seen = new Set<string>();
  const out: EndpointCandidate[] = [];
  for (const candidate of candidates) {
    const key = `${candidate.barIndex}:${candidate.price.toFixed(8)}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    out.push(candidate);
  }
  return out;
}

/** Resolves bar index. */
export function resolveBarIndex(
  visionBarIndex: number,
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
): number {
  return resolvePatternBarIndex(visionBarIndex, candles, viewport);
}
