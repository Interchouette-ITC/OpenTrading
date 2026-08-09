// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  formatPrice,
  formatSmallPercentage,
  formatVolume,
} from '../shell/number-format.util';

export interface ExchangeSpecificFieldMeta {
  label: string;
  title: string;
  format: 'price' | 'volume' | 'rate' | 'decimal' | 'price_pair';
}

/** Known `exchange_specific` keys in API display order per exchange id. */
const FIELD_ORDER_BY_EXCHANGE: Readonly<Record<number, readonly string[]>> = {
  10: ['premium', 'midPx', 'prevDayPx', 'dayBaseVlm', 'dayNtlVlm', 'impactPxs'],
  11: ['estimated_delivery_price', 'interest_value', 'min_price', 'max_price'],
  13: ['next_funding_time', 'funding_interval'],
};

const FIELD_META: Readonly<Record<string, ExchangeSpecificFieldMeta>> = {
  estimated_delivery_price: {
    label: 'Est. delivery price',
    title:
      'Deribit estimate of the delivery price for dated futures; for perpetuals, a reference settlement price.',
    format: 'price',
  },
  interest_value: {
    label: 'Interest value',
    title:
      'Deribit interest component used in fair-value and funding calculations.',
    format: 'decimal',
  },
  min_price: {
    label: 'Min price',
    title: 'Lower bound of the Deribit price band for this instrument.',
    format: 'price',
  },
  max_price: {
    label: 'Max price',
    title: 'Upper bound of the Deribit price band for this instrument.',
    format: 'price',
  },
  premium: {
    label: 'Premium',
    title:
      'Hyperliquid mark premium over the oracle: (mark − oracle) / oracle.',
    format: 'rate',
  },
  midPx: {
    label: 'Mid price',
    title: 'Hyperliquid mid price from the active asset context.',
    format: 'price',
  },
  prevDayPx: {
    label: 'Previous day price',
    title: 'Hyperliquid prior-day reference price for the perpetual.',
    format: 'price',
  },
  dayBaseVlm: {
    label: 'Day base volume',
    title: 'Hyperliquid 24h traded volume in base asset units.',
    format: 'volume',
  },
  dayNtlVlm: {
    label: 'Day notional volume',
    title: 'Hyperliquid 24h traded volume in quote (notional) terms.',
    format: 'volume',
  },
  impactPxs: {
    label: 'Impact prices',
    title:
      'Hyperliquid bid and ask prices for a standard impact size (used for spread and liquidity context).',
    format: 'price_pair',
  },
  next_funding_time: {
    label: 'Next funding time',
    title: 'Bitunix next funding rate settlement time (Unix ms).',
    format: 'decimal',
  },
  funding_interval: {
    label: 'Funding interval',
    title: 'Bitunix funding settlement interval in hours.',
    format: 'decimal',
  },
};

export interface ExchangeSpecificDisplayEntry {
  key: string;
  label: string;
  title: string;
  value: string;
}

function parseFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number.parseFloat(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function humanizeFieldKey(key: string): string {
  const spaced = key.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function metaForKey(key: string): ExchangeSpecificFieldMeta {
  return (
    FIELD_META[key] ?? {
      label: humanizeFieldKey(key),
      title: humanizeFieldKey(key),
      format: 'price',
    }
  );
}

function formatDecimal(value: number): string {
  return value
    .toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 8,
    })
    .replace('.', ',');
}

function formatExchangeSpecificValue(
  key: string,
  value: unknown,
  meta: ExchangeSpecificFieldMeta,
): string | null {
  if (value == null) return null;

  if (meta.format === 'price_pair' && Array.isArray(value)) {
    const prices = value
      .map((item) => parseFiniteNumber(item))
      .filter((item): item is number => item != null);
    if (prices.length === 0) return null;
    return prices.map((price) => formatPrice(price)).join(' · ');
  }

  const number = parseFiniteNumber(value);
  if (number == null) {
    if (typeof value === 'string') return value;
    return JSON.stringify(value);
  }

  switch (meta.format) {
    case 'volume':
      return formatVolume(number);
    case 'rate':
      return formatSmallPercentage(number * 100);
    case 'decimal':
      return formatDecimal(number);
    case 'price':
      return formatPrice(number);
    default:
      return formatPrice(number);
  }
}

function sortKeys(exchangeId: number, keys: string[]): string[] {
  const order = FIELD_ORDER_BY_EXCHANGE[exchangeId];
  if (!order) {
    return [...keys].sort((a, b) => a.localeCompare(b));
  }
  const rank = new Map(order.map((key, index) => [key, index]));
  return [...keys].sort((a, b) => {
    const aRank = rank.get(a) ?? Number.MAX_SAFE_INTEGER;
    const bRank = rank.get(b) ?? Number.MAX_SAFE_INTEGER;
    if (aRank !== bRank) return aRank - bRank;
    return a.localeCompare(b);
  });
}

/** Maps raw `exchange_specific` JSON to labeled detail-panel rows. */
export function exchangeSpecificDisplayEntries(
  exchangeId: number,
  data: Record<string, unknown> | null | undefined,
): ExchangeSpecificDisplayEntry[] {
  if (!data) return [];

  const keys = sortKeys(
    exchangeId,
    Object.keys(data).filter((key) => data[key] != null),
  );

  const entries: ExchangeSpecificDisplayEntry[] = [];
  for (const key of keys) {
    const meta = metaForKey(key);
    const value = formatExchangeSpecificValue(key, data[key], meta);
    if (value == null) continue;
    entries.push({
      key,
      label: meta.label,
      title: meta.title,
      value,
    });
  }
  return entries;
}

/** Groups display entries into pairs for `detail__stat-row` layout. */
export function exchangeSpecificDisplayRows(
  entries: readonly ExchangeSpecificDisplayEntry[],
): ExchangeSpecificDisplayEntry[][] {
  const rows: ExchangeSpecificDisplayEntry[][] = [];
  for (let index = 0; index < entries.length; index += 2) {
    rows.push(entries.slice(index, index + 2));
  }
  return rows;
}
