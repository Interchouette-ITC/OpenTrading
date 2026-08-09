// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { DetectedPattern } from '../ai/llm-chat.service';
import type { PatternTrendlineOverlay } from './pattern-recognition.service';
import {
  formatPatternLevelLabel,
  resolvePatternFamily,
} from './pattern-family.util';
import { classifyBoundaryLines } from './pattern-boundary-lines.util';
import { isHorizontalPatternLine } from './pattern-exit-point.util';

export interface RichLevelDraw {
  price: number;
  label: string;
  kind: 'target' | 'invalidation' | 'level';
}

/** Returns true when price is within toleranceRatio of any reference price. */
export function patternPriceMatchesReference(
  price: number,
  referencePrices: number[],
  toleranceRatio = 0.001,
): boolean {
  if (!Number.isFinite(price)) {
    return false;
  }
  for (const ref of referencePrices) {
    if (!Number.isFinite(ref)) {
      continue;
    }
    const base = Math.max(Math.abs(ref), 1);
    if (Math.abs(price - ref) / base <= toleranceRatio) {
      return true;
    }
  }
  return false;
}

/** Horizontal level prices used for marker dedupe (targets, invalidation, levels). */
export function collectPatternLevelPrices(pattern: DetectedPattern): number[] {
  return collectRichLevelDraws(pattern).map((draw) => draw.price);
}

function patternLinesToTrendlines(
  pattern: DetectedPattern,
): PatternTrendlineOverlay[] {
  const out: PatternTrendlineOverlay[] = [];
  for (const line of pattern.lines ?? []) {
    const from = line.fromPrice;
    const to = line.toPrice;
    const fromTime = line.fromTime;
    const toTime = line.toTime;
    if (
      from == null ||
      to == null ||
      fromTime == null ||
      toTime == null ||
      !Number.isFinite(from) ||
      !Number.isFinite(to)
    ) {
      continue;
    }
    out.push({
      fromTime,
      fromPrice: from,
      toTime,
      toPrice: to,
      label: line.label,
    });
  }
  return out;
}

function patternHasChannelBoundaries(pattern: DetectedPattern): boolean {
  const { upper, lower } = classifyBoundaryLines(
    patternLinesToTrendlines(pattern),
  );
  return upper.length > 0 && lower.length > 0;
}

/** Drops support/resistance/neckline levels when channel boundaries exist in lines[]. */
export function shouldSkipTwoBoundaryLevel(
  label: string | undefined,
  pattern: DetectedPattern,
): boolean {
  if (resolvePatternFamily(pattern.id) !== 'two_boundary') {
    return false;
  }
  if (!patternHasChannelBoundaries(pattern)) {
    return false;
  }
  const normalized = (label ?? '').toLowerCase();
  return (
    normalized.includes('support') ||
    normalized.includes('resistance') ||
    normalized.includes('neckline')
  );
}

function isDrawableLevelLabel(label: string | undefined): boolean {
  const normalized = (label ?? '').toLowerCase();
  return (
    normalized.includes('neckline') ||
    normalized.includes('support') ||
    normalized.includes('resistance') ||
    normalized.includes('midline') ||
    normalized.includes('range')
  );
}

function levelLabelFromEntry(label: string | undefined): string {
  const normalized = (label ?? '').toLowerCase();
  if (normalized.includes('neckline')) {
    return 'Neckline';
  }
  if (normalized.includes('support')) {
    return 'Support';
  }
  if (normalized.includes('resistance')) {
    return 'Resistance';
  }
  return formatPatternLevelLabel('level', { levelLabel: label });
}

/** Collects drawable horizontal levels for rich SVG (targets, invalidation, pattern.levels). */
export function collectRichLevelDraws(
  pattern: DetectedPattern,
): RichLevelDraw[] {
  const out: RichLevelDraw[] = [];
  const seen = new Set<number>();

  const pushPrice = (
    price: number,
    label: string,
    kind: RichLevelDraw['kind'],
  ): void => {
    if (!Number.isFinite(price)) {
      return;
    }
    if (kind === 'invalidation' && price === 0) {
      return;
    }
    const key = Math.round(price * 1e6);
    if (seen.has(key)) {
      return;
    }
    seen.add(key);
    out.push({ price, label, kind });
  };

  if (Array.isArray(pattern.targets)) {
    const targetCount = pattern.targets.length;
    pattern.targets.forEach((target, index) => {
      const label = formatPatternLevelLabel('target', {
        targetIndex: index,
        targetCount,
      });
      pushPrice(target, label, 'target');
    });
  }

  if (pattern.invalidation != null) {
    pushPrice(
      pattern.invalidation,
      formatPatternLevelLabel('invalidation'),
      'invalidation',
    );
  }

  for (const level of pattern.levels ?? []) {
    if (!Number.isFinite(level.price)) {
      continue;
    }
    if (shouldSkipTwoBoundaryLevel(level.label, pattern)) {
      continue;
    }
    if (!isDrawableLevelLabel(level.label)) {
      continue;
    }
    pushPrice(level.price, levelLabelFromEntry(level.label), 'level');
  }

  for (const line of pattern.lines ?? []) {
    if (!isHorizontalPatternLine(line) || !isDrawableLevelLabel(line.label)) {
      continue;
    }
    if (shouldSkipTwoBoundaryLevel(line.label, pattern)) {
      continue;
    }
    const from = line.fromPrice;
    const to = line.toPrice;
    if (
      from == null ||
      to == null ||
      !Number.isFinite(from) ||
      !Number.isFinite(to)
    ) {
      continue;
    }
    pushPrice((from + to) / 2, levelLabelFromEntry(line.label), 'level');
  }

  return out;
}

/** Prices referenced by the pattern for viewport expansion. */
export function collectPatternReferencePrices(
  pattern: DetectedPattern,
): number[] {
  const prices: number[] = [];
  for (const draw of collectRichLevelDraws(pattern)) {
    prices.push(draw.price);
  }
  for (const line of pattern.lines ?? []) {
    if (line.fromPrice != null && Number.isFinite(line.fromPrice)) {
      prices.push(line.fromPrice);
    }
    if (line.toPrice != null && Number.isFinite(line.toPrice)) {
      prices.push(line.toPrice);
    }
  }
  return prices;
}
