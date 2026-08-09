// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

const EXCHANGE_LOGO_FILES: Record<number, string> = {
  1: 'binance.svg',
  2: 'kucoin.svg',
  3: 'coinbase.svg',
  4: 'okx.svg',
  5: 'bybit.svg',
  6: 'kraken.svg',
  7: 'bitget.svg',
  8: 'bitstamp.svg',
  9: 'htx.svg',
  10: 'hyperliquid.svg',
  11: 'deribit.svg',
  // Bitunix spot (12) and perpetual (13) share the same brand mark.
  12: 'bitunix.svg',
  13: 'bitunix.svg',
};

/** Public SVG path for an exchange brand mark (respects document base href). */
export function exchangeLogoSrc(exchangeId: number): string | null {
  const file = EXCHANGE_LOGO_FILES[exchangeId];
  if (!file) return null;
  const relative = `svg/exchanges/${file}`;
  if (typeof document === 'undefined') {
    return `/${relative}`;
  }
  return new URL(relative, document.baseURI).href;
}
