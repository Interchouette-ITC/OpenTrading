// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { EXCHANGE_TRADE_URLS } from '../constants/exchange-url.constants';
import type { ExchangeEntry } from './exchange.service';
import { symbolToPair } from './asset-name.util';

function pairForFormat(
  symbol: string,
  symbolFormat: ExchangeEntry['symbol_format'],
): string | null {
  const hyphenPair = symbolToPair(symbol);
  if (!hyphenPair) return null;
  if (symbolFormat === 'slash') {
    return hyphenPair.replace('-', '/');
  }
  if (symbolFormat === 'lowercase_slash') {
    return hyphenPair.replace('-', '/').toLowerCase();
  }
  if (symbolFormat === 'underscore') {
    return hyphenPair.replace('-', '_').toLowerCase();
  }
  return hyphenPair;
}

function deribitWireSymbol(symbol: string): string {
  const trimmed = (symbol || '').trim().toUpperCase();
  if (trimmed.endsWith('USDC') && trimmed.length > 4) {
    const base = trimmed.slice(0, -4);
    return `${base}_USDC-PERPETUAL`;
  }
  if (trimmed.endsWith('USD') && trimmed.length > 3) {
    const base = trimmed.slice(0, -3);
    return `${base}-PERPETUAL`;
  }
  return trimmed;
}

/**
 * Builds a trade URL from an API `trade_url_template` (`{symbol}` or `{pair}` placeholders).
 */
export function buildTradeUrlFromTemplate(
  template: string,
  symbol: string,
  symbolFormat: ExchangeEntry['symbol_format'] = 'concat',
): string | null {
  const trimmed = (symbol || '').trim().toUpperCase();
  if (!trimmed) return null;
  if (symbolFormat === 'concat') {
    return template.replace('{symbol}', trimmed).replace('{pair}', trimmed);
  }
  const pair = pairForFormat(trimmed, symbolFormat);
  if (!pair) return null;
  return template.replace('{symbol}', trimmed).replace('{pair}', pair);
}

/**
 * Returns the spot trading URL for the given exchange and symbol, or null if unknown exchange.
 * When `entry` is provided (from `ExchangeService`), uses API `trade_url_template`.
 */
export function getExchangeTradeUrl(
  exchangeId: number,
  symbol: string,
  entry?: ExchangeEntry | null,
): string | null {
  if (entry?.trade_url_template) {
    let tradeSymbol = symbol;
    if (exchangeId === 10 && tradeSymbol.toUpperCase().endsWith('USD')) {
      tradeSymbol = tradeSymbol.slice(0, -3);
    }
    if (exchangeId === 11) {
      tradeSymbol = deribitWireSymbol(tradeSymbol);
    }
    return buildTradeUrlFromTemplate(
      entry.trade_url_template,
      tradeSymbol,
      entry.symbol_format,
    );
  }
  const pair = symbolToPair(symbol);
  const binanceSymbol = (symbol || '').trim().toUpperCase();
  switch (exchangeId) {
    case 1:
      return `${EXCHANGE_TRADE_URLS.binance}/${binanceSymbol}`;
    case 2:
      return pair ? `${EXCHANGE_TRADE_URLS.kucoin}/${pair}` : null;
    case 3:
      return pair ? `${EXCHANGE_TRADE_URLS.coinbase}/${pair}` : null;
    default:
      return null;
  }
}
