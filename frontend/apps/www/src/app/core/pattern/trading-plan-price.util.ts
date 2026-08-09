// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { TradingPlanPayload } from '../ai/conversation.service';
import type { PriceOverlay } from './pattern-recognition.service';
import { formatRecoAxisLabel } from './pattern-family.util';
import { parseNumericPrice } from '../market/numeric-price.util';

/** Comma-grouped prices first; plain digit runs otherwise (avoids splitting 62800 into 628). */
const PLAN_PRICE_TOKEN = /-?\d{1,3}(?:,\d{3})+(?:\.\d+)?|-?\d+(?:\.\d+)?/g;

const BEARISH_PLAN_DIRECTIONS = new Set(['BEARISH', 'SHORT']);
const BULLISH_PLAN_DIRECTIONS = new Set(['BULLISH', 'LONG']);

/** True when direction is bearish (BEARISH or SHORT). */
export function isPlanDirectionBearish(direction: string | undefined): boolean {
  if (!direction?.trim()) {
    return false;
  }
  return BEARISH_PLAN_DIRECTIONS.has(direction.trim().toUpperCase());
}

/** True when direction is bullish (BULLISH or LONG). */
export function isPlanDirectionBullish(direction: string | undefined): boolean {
  if (!direction?.trim()) {
    return false;
  }
  return BULLISH_PLAN_DIRECTIONS.has(direction.trim().toUpperCase());
}

/** Extracts all finite prices from a trading-plan string field. */
export function parsePlanPriceNumbers(value: string): number[] {
  const trimmed = value.trim();
  if (!trimmed) return [];
  const matches = trimmed.match(PLAN_PRICE_TOKEN);
  if (!matches?.length) return [];
  const out: number[] = [];
  for (const token of matches) {
    const price = parseNumericPrice(token);
    if (price != null && price > 0) {
      out.push(price);
    }
  }
  return out;
}

export interface PlanEntryZone {
  low: number;
  high: number;
}

/** Returns the price band between two parsed entry levels, if present. */
export function buildPlanEntryZone(
  plan: TradingPlanPayload,
): PlanEntryZone | null {
  const entryPrices = parsePlanPriceNumbers(plan.entry);
  if (entryPrices.length < 2) {
    return null;
  }
  const low = Math.min(entryPrices[0], entryPrices[1]);
  const high = Math.max(entryPrices[0], entryPrices[1]);
  if (!Number.isFinite(low) || !Number.isFinite(high) || low >= high) {
    return null;
  }
  return { low, high };
}

/** Builds chart price overlays from a trading plan at exact parsed prices. */
export function buildPlanLevelOverlays(
  plan: TradingPlanPayload,
): Omit<PriceOverlay, 'source'>[] {
  const overlays: Omit<PriceOverlay, 'source'>[] = [];

  const entryPrices = parsePlanPriceNumbers(plan.entry);
  const entryLabel = formatRecoAxisLabel('level', { levelLabel: 'entry' });
  if (entryPrices.length === 1) {
    overlays.push({
      price: entryPrices[0],
      kind: 'level',
      axisLabel: entryLabel,
    });
  } else if (entryPrices.length >= 2) {
    const low = Math.min(entryPrices[0], entryPrices[1]);
    const high = Math.max(entryPrices[0], entryPrices[1]);
    overlays.push({ price: low, kind: 'level', axisLabel: entryLabel });
    overlays.push({ price: high, kind: 'level', axisLabel: entryLabel });
  }

  const targets = plan.targets ?? [];
  targets.forEach((target, index) => {
    const prices = parsePlanPriceNumbers(target);
    const price = prices[0];
    if (price != null) {
      overlays.push({
        price,
        kind: 'target',
        axisLabel: formatRecoAxisLabel('target', {
          targetIndex: index,
          targetCount: targets.length,
        }),
      });
    }
  });

  const invalidationPrices = parsePlanPriceNumbers(plan.invalidation);
  const invalidation = invalidationPrices[0];
  if (invalidation != null) {
    overlays.push({
      price: invalidation,
      kind: 'invalidation',
      axisLabel: formatRecoAxisLabel('invalidation'),
    });
  }

  return overlays;
}

/** Counts drawable plan overlay lines without mutating state. */
export function countDrawablePlanOverlays(plan: TradingPlanPayload): number {
  return buildPlanLevelOverlays(plan).length;
}

/** Price matches within tolerance. */
export function priceMatchesWithinTolerance(
  a: number,
  b: number,
  toleranceRatio = 1e-6,
): boolean {
  const tolerance = Math.max(1e-6, Math.abs(a) * toleranceRatio);
  return Math.abs(a - b) <= tolerance;
}
