// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** Space as thousands separator (e.g. 67 432). */
export function thousandsSpace(s: string): string {
  return s.replace(/,/g, ' ');
}

/** Decimal separator: comma (e.g. 67 432,52). */
function decimalComma(s: string): string {
  return s.replace('.', ',');
}

/**
 * Format an integer with space as thousands separator (e.g. 1 845 390).
 */
export function formatInteger(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return thousandsSpace(
    Math.round(value).toLocaleString('en-US', {
      maximumFractionDigits: 0,
      minimumFractionDigits: 0,
    }),
  );
}

/**
 * Format a price. When decimals omitted uses min 2, max 8 fraction digits. Space thousands, comma decimals.
 */
export function formatPrice(value: number, decimals?: number): string {
  if (!Number.isFinite(value)) return '—';
  const opts =
    decimals != null
      ? { minimumFractionDigits: decimals, maximumFractionDigits: decimals }
      : { minimumFractionDigits: 2, maximumFractionDigits: 8 };
  return decimalComma(thousandsSpace(value.toLocaleString('en-US', opts)));
}

/**
 * Format an API-provided price string: normalize (min 2 decimals, strip trailing zeros), space thousands, comma decimals.
 */
export function formatPriceDisplay(display: string): string {
  const n = Number.parseFloat(display);
  if (Number.isFinite(n)) {
    return decimalComma(
      thousandsSpace(
        n.toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 8,
        }),
      ),
    );
  }
  const i = display.indexOf('.');
  const intPart = i >= 0 ? display.slice(0, i) : display;
  const rest = i >= 0 ? display.slice(i) : '';
  const withSpaces = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return withSpaces + (rest ? ',' + rest.slice(1) : '');
}

/**
 * Format a price for chart axis: no decimals when |value| >= 10_000. Space thousands, comma decimals.
 */
export function formatPriceAxis(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const decimals = Math.abs(value) >= 10_000 ? 0 : 2;
  return decimalComma(
    thousandsSpace(
      value.toLocaleString('en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }),
    ),
  );
}

/**
 * Format a change value: no plus for positive, minus for negative; optionally as percentage.
 * Never show -0,00 or -0,00%; display 0,00 / 0,00% instead. Space thousands, comma decimals.
 */
export function formatChange(value: number, asPercent = false): string {
  if (!Number.isFinite(value)) return '—';
  const s = asPercent
    ? `${value.toFixed(2)}%`
    : thousandsSpace(
        value.toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }),
      );
  if (s === '-0.00') return '0,00';
  if (s === '-0.00%') return '0,00%';
  return decimalComma(s);
}

/** True when change rounded to 2 decimals is positive (then green). */
export function isChangePositive(change: number | undefined): boolean {
  if (change == null || !Number.isFinite(change)) return false;
  return Math.round(change * 100) / 100 > 0;
}

/** True when change rounded to 2 decimals is negative (then red). */
export function isChangeNegative(change: number | undefined): boolean {
  if (change == null || !Number.isFinite(change)) return false;
  return Math.round(change * 100) / 100 < 0;
}

/**
 * Format volume with K/M/B suffix. Comma for decimals.
 */
export function formatVolume(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '—';
  if (value >= 1e9) return `${decimalComma((value / 1e9).toFixed(2))} B`;
  if (value >= 1e6) return `${decimalComma((value / 1e6).toFixed(2))} M`;
  if (value >= 1e3) return `${decimalComma((value / 1e3).toFixed(2))} K`;
  return decimalComma(value.toFixed(2));
}

/**
 * Format a small percentage (e.g. funding, basis) with extra precision when magnitude is tiny.
 */
export function formatSmallPercentage(value: number, signed = false): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const decimals = abs >= 0.01 ? 2 : abs >= 0.0001 ? 4 : 6;
  const prefix = signed ? (value >= 0 ? '+' : '') : '';
  const formatted = value.toFixed(decimals);
  if (
    formatted === '-0.000000' ||
    formatted === '-0.0000' ||
    formatted === '-0.00'
  ) {
    return `${prefix}0,${'0'.repeat(decimals)}%`;
  }
  return `${prefix}${decimalComma(formatted)}%`;
}

/**
 * Format a percentage with optional sign. Comma for decimals.
 */
export function formatPercentage(value: number, signed = false): string {
  if (!Number.isFinite(value)) return '—';
  const prefix = signed ? (value >= 0 ? '+' : '') : '';
  return `${prefix}${decimalComma(value.toFixed(2))}%`;
}
