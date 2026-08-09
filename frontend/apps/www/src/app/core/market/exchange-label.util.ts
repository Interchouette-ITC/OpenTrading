// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

const EXCHANGE_LABELS: Record<string, string> = {
  binance: 'Binance',
  kucoin: 'KuCoin',
  coinbase: 'Coinbase',
  okx: 'OKX',
  bybit: 'Bybit',
  kraken: 'Kraken',
  bitget: 'Bitget',
  bitunix: 'Bitunix',
  'bitunix spot': 'Bitunix Spot',
  'bitunix perpetual': 'Bitunix Perpetual',
};

/** Returns a display label for an exchange registry name. */
export function toExchangeLabel(exchange: string): string {
  if (!exchange) return exchange;
  const lower = exchange.trim().toLowerCase();
  return EXCHANGE_LABELS[lower] ?? capitalizeWord(exchange);
}

function capitalizeWord(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return trimmed;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
}
