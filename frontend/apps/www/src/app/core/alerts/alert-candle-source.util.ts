// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { calculate_renko_atr, WasmOhlcv } from 'open-trading-wasm';
import type { OhlcCandle } from '../chart/load/chart.service';
import { ATR_PERIOD } from '../constants/indicator.constants';
import {
  DEFAULT_PRICE_CANDLE_MODE,
  isPriceCandleMode,
  PRICE_CANDLE_MODE_LABELS,
  PriceCandleMode,
  type CenterSectionLayout,
} from '../types/center-chart.types';
import { buildHeikinAshiCandles } from '../chart/indicators/indicator-data.util';
import {
  candleDirection,
  createExchangeBarCloseState,
  detectCandleSnapshotChangeWithState,
  type CandleSnapshotChange,
  type ExchangeBarCloseState,
} from '../chart/price/candle-close.util';

export interface AlertSnapshotDetectResult {
  change: CandleSnapshotChange;
  nextRenkoBrickCount: number;
}

/** Returns candle source when value is valid; otherwise null (no fallback). */
export function parseAlertCandleSource(value: unknown): PriceCandleMode | null {
  return isPriceCandleMode(value) ? value : null;
}

/** Alert candle source label. */
export function alertCandleSourceLabel(source: PriceCandleMode): string {
  return PRICE_CANDLE_MODE_LABELS[source];
}

/** Close phrase for firing history summaries. */
export function alertCloseSummaryLabel(
  interval: string,
  source: PriceCandleMode,
  direction: string,
): string {
  const kind =
    source === PriceCandleMode.Renko
      ? 'Renko brick'
      : source === PriceCandleMode.HeikinAshi
        ? 'Heikin Ashi candle'
        : 'regular candle';
  return `${interval} ${kind} closed ${direction}`;
}

/** First price section mode from layout storage, else app default. */
export function primaryPriceSectionCandleMode(
  sections: readonly CenterSectionLayout[],
  modes: Record<string, PriceCandleMode>,
): PriceCandleMode {
  const priceSection = sections.find(
    (section) => section.chartType === 'price',
  );
  if (!priceSection) {
    return DEFAULT_PRICE_CANDLE_MODE;
  }
  return modes[priceSection.id] ?? DEFAULT_PRICE_CANDLE_MODE;
}

/** Renko brick count from ATR bricks for the series. */
function renkoBrickCount(candles: OhlcCandle[]): number {
  if (candles.length === 0) {
    return 0;
  }
  const ohlcv = candles.map(
    (c) => new WasmOhlcv(c.open, c.high, c.low, c.close, c.volume),
  );
  return calculate_renko_atr(ohlcv, ATR_PERIOD).length;
}

/** OHLC series used for direction and reversal on the alert's candle source. */
export function evaluationCandlesForSource(
  candles: OhlcCandle[],
  source: PriceCandleMode,
): OhlcCandle[] {
  if (source === PriceCandleMode.HeikinAshi) {
    return heikinAshiAsOhlc(candles);
  }
  if (source === PriceCandleMode.Renko) {
    return renkoBricksAsOhlc(candles);
  }
  return candles;
}

/**
 * Detects when an alert should fire based on candle source.
 * Regular and Heikin Ashi use exchange bar boundaries; Renko uses new bricks.
 */
export function detectAlertSnapshotChange(
  prev: OhlcCandle[],
  next: OhlcCandle[],
  source: PriceCandleMode,
  prevRenkoBrickCount: number,
  exchangeBarState: ExchangeBarCloseState = createExchangeBarCloseState(),
): AlertSnapshotDetectResult & { exchangeBarState: ExchangeBarCloseState } {
  if (source === PriceCandleMode.Renko) {
    const result = detectRenkoAlertChange(prev, next, prevRenkoBrickCount);
    return { ...result, exchangeBarState };
  }

  const { change, state } = detectCandleSnapshotChangeWithState(
    prev,
    next,
    exchangeBarState,
  );
  if (
    source === PriceCandleMode.HeikinAshi &&
    change.kind === 'bar_closed' &&
    change.closedBarIndex !== undefined
  ) {
    return {
      change: applyHeikinDirection(next, change),
      nextRenkoBrickCount: 0,
      exchangeBarState: state,
    };
  }

  return { change, nextRenkoBrickCount: 0, exchangeBarState: state };
}

function detectRenkoAlertChange(
  prev: OhlcCandle[],
  next: OhlcCandle[],
  prevRenkoBrickCount: number,
): AlertSnapshotDetectResult {
  const nextRenkoBrickCount = renkoBrickCount(next);
  if (next.length === 0) {
    return { change: { kind: 'none' }, nextRenkoBrickCount: 0 };
  }
  if (prev.length === 0) {
    return { change: { kind: 'initial' }, nextRenkoBrickCount };
  }

  if (nextRenkoBrickCount <= prevRenkoBrickCount) {
    const { change } = detectCandleSnapshotChangeWithState(
      prev,
      next,
      createExchangeBarCloseState(),
    );
    return {
      change:
        change.kind === 'bar_closed' ? { kind: 'forming_update' } : change,
      nextRenkoBrickCount,
    };
  }

  const ohlcv = next.map(
    (c) => new WasmOhlcv(c.open, c.high, c.low, c.close, c.volume),
  );
  const bricks = calculate_renko_atr(ohlcv, ATR_PERIOD);
  const brick = bricks[bricks.length - 1];
  if (!brick) {
    return { change: { kind: 'series_refresh' }, nextRenkoBrickCount };
  }

  const sourceIndex = Math.min(
    Math.max(0, brick.source_index),
    next.length - 1,
  );
  const closedBar: OhlcCandle = {
    ...next[sourceIndex],
    open: brick.open,
    high: brick.high,
    low: brick.low,
    close: brick.close,
    volume: 0,
  };
  const direction = brick.up ? 'up' : 'down';

  return {
    change: {
      kind: 'bar_closed',
      closedBarIndex: sourceIndex,
      closedBar,
      direction,
    },
    nextRenkoBrickCount,
  };
}

function applyHeikinDirection(
  candles: OhlcCandle[],
  change: CandleSnapshotChange,
): CandleSnapshotChange {
  const index = change.closedBarIndex;
  if (index === undefined) {
    return change;
  }
  const ha = buildHeikinAshiCandles(candles).raw[index];
  const base = candles[index];
  if (!ha || !base) {
    return change;
  }
  const closedBar: OhlcCandle = {
    ...base,
    open: ha.open,
    high: ha.high,
    low: ha.low,
    close: ha.close,
  };
  return {
    ...change,
    closedBar,
    direction: candleDirection(closedBar),
  };
}

function heikinAshiAsOhlc(candles: OhlcCandle[]): OhlcCandle[] {
  const { raw } = buildHeikinAshiCandles(candles);
  return candles.map((candle, index) => {
    const ha = raw[index];
    if (!ha) {
      return candle;
    }
    return {
      ...candle,
      open: ha.open,
      high: ha.high,
      low: ha.low,
      close: ha.close,
    };
  });
}

function renkoBricksAsOhlc(candles: OhlcCandle[]): OhlcCandle[] {
  if (candles.length === 0) {
    return [];
  }
  const ohlcv = candles.map(
    (c) => new WasmOhlcv(c.open, c.high, c.low, c.close, c.volume),
  );
  const bricks = calculate_renko_atr(ohlcv, ATR_PERIOD);
  return bricks.map((brick) => {
    const sourceIndex = Math.min(
      Math.max(0, brick.source_index),
      candles.length - 1,
    );
    const source = candles[sourceIndex];
    return {
      open_time: source.open_time,
      open: brick.open,
      high: brick.high,
      low: brick.low,
      close: brick.close,
      volume: 0,
    };
  });
}
