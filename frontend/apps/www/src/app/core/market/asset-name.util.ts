// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { QUOTE_CURRENCIES_PARSE_ORDER } from '../enums/quote-currency.enum';

/** Common quote suffixes to strip when deriving base symbol from trading pair. */
const QUOTE_SUFFIXES = QUOTE_CURRENCIES_PARSE_ORDER;

/**
 * Returns the base part of a trading symbol (e.g. BTC from BTCUSDT).
 */
export function symbolToBase(symbol: string): string {
  const s = (symbol || '').trim().toUpperCase();
  if (!s) return '';
  for (const suffix of QUOTE_SUFFIXES) {
    if (s.endsWith(suffix)) {
      return s.slice(0, -suffix.length) || s;
    }
  }
  return s;
}

/**
 * Returns the quote part of a trading symbol (e.g. USDT from BTCUSDT). Empty when unknown.
 */
export function symbolToQuote(symbol: string): string {
  const s = (symbol || '').trim().toUpperCase();
  if (!s) return '';
  for (const suffix of QUOTE_SUFFIXES) {
    if (s.endsWith(suffix)) {
      return suffix;
    }
  }
  return '';
}

/**
 * Returns BASE-QUOTE format for symbol (e.g. BTC-USDT). Used by exchange URLs and display.
 */
export function symbolToPair(symbol: string): string {
  const s = (symbol || '').trim().toUpperCase();
  if (!s) return '';
  for (const suffix of QUOTE_SUFFIXES) {
    if (s.endsWith(suffix)) {
      const base = s.slice(0, -suffix.length);
      return base ? `${base}-${suffix}` : s;
    }
  }
  return s;
}
