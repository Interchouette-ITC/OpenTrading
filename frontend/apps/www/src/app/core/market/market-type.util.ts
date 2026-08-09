// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** Supported instrument market types in API and UI. */
export enum MarketType {
  Spot = 'spot',
  Perpetual = 'perpetual',
}

export const DEFAULT_MARKET_TYPE = MarketType.Spot;

const PERPETUAL_ALIASES = new Set(['perpetual', 'perp']);

/** Normalizes API/DB market type strings; unknown values fall back to spot. */
export function normalizeMarketType(
  value: string | null | undefined,
): MarketType {
  const normalized = (value || '').trim().toLowerCase();
  if (PERPETUAL_ALIASES.has(normalized)) {
    return MarketType.Perpetual;
  }
  return MarketType.Spot;
}

/** Display label for the detail panel market row. */
export function marketTypeLabel(
  marketType: MarketType | null | undefined,
): string {
  return normalizeMarketType(marketType) === MarketType.Perpetual
    ? 'Perpetual'
    : 'Spot';
}

/** Market type supports exchange. */
export function marketTypeSupportsExchange(
  supported: readonly string[] | undefined,
  marketType: MarketType,
): boolean {
  return (supported ?? [MarketType.Spot]).includes(marketType);
}
