// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../load/chart.service';

export type CandleDirection = 'up' | 'down' | 'flat';

export type CandleSnapshotChangeKind =
  | 'none'
  | 'initial'
  | 'forming_update'
  | 'bar_closed'
  | 'series_refresh';

export interface CandleSnapshotChange {
  kind: CandleSnapshotChangeKind;
  /** Index of the bar that just closed (when kind is bar_closed). */
  closedBarIndex?: number;
  closedBar?: OhlcCandle;
  direction?: CandleDirection;
}

/** Tracks the exchange forming bar between OHLC snapshot polls. */
export interface ExchangeBarCloseState {
  lastFormingOpenTime: number | null;
}

/** Creates exchange bar close state. */
export function createExchangeBarCloseState(): ExchangeBarCloseState {
  return { lastFormingOpenTime: null };
}

/** Returns true when two OHLC rows represent the same bar with identical fields. */
export function ohlcCandlesEqual(a: OhlcCandle, b: OhlcCandle): boolean {
  return (
    a.open_time === b.open_time &&
    a.open === b.open &&
    a.high === b.high &&
    a.low === b.low &&
    a.close === b.close &&
    a.volume === b.volume
  );
}

/** Bullish / bearish / doji classification for one bar. */
export function candleDirection(candle: OhlcCandle): CandleDirection {
  if (candle.close > candle.open) return 'up';
  if (candle.close < candle.open) return 'down';
  return 'flat';
}

/**
 * Mirrors `PriceChartService.canIncrementallyUpdateLastBar`: same length (forming tick)
 * or length + 1 (prior bar frozen, new forming bar appended).
 */
export function canIncrementallyUpdateLastBar(
  prev: OhlcCandle[],
  next: OhlcCandle[],
): boolean {
  if (prev.length === 0 || next.length === 0) {
    return false;
  }
  if (next.length === prev.length) {
    for (let index = 0; index < prev.length - 1; index += 1) {
      if (!ohlcCandlesEqual(prev[index], next[index])) {
        return false;
      }
    }
    return true;
  }
  if (next.length === prev.length + 1) {
    for (let index = 0; index < prev.length; index += 1) {
      if (!ohlcCandlesEqual(prev[index], next[index])) {
        return false;
      }
    }
    return true;
  }
  return false;
}

/**
 * True when the chart series must be rebuilt with setData (rolling shrink, head
 * shift at fixed capacity, or any change that is not a forming tick / tail append).
 */
export function requiresFullSeriesRefresh(
  prev: OhlcCandle[],
  next: OhlcCandle[],
): boolean {
  if (prev.length === 0 || next.length === 0) {
    return false;
  }
  if (next.length < prev.length) {
    return true;
  }
  if (
    next.length === prev.length &&
    prev[0]?.open_time !== next[0]?.open_time
  ) {
    return true;
  }
  return !canIncrementallyUpdateLastBar(prev, next);
}

/** True when update() on the last bar is sufficient for this OHLC snapshot pair. */
export function canApplyIncrementalBarUpdate(
  prev: OhlcCandle[],
  next: OhlcCandle[],
): boolean {
  return !requiresFullSeriesRefresh(prev, next);
}

/** True when on-chart bar count matches an incremental OHLC snapshot (forming or tail append). */
export function canIncrementallyApplyToSeries(
  seriesLengthBefore: number | null | undefined,
  prev: OhlcCandle[],
  next: OhlcCandle[],
): boolean {
  if (!canApplyIncrementalBarUpdate(prev, next)) {
    return false;
  }
  const onChart = seriesLengthBefore ?? next.length;
  if (onChart > next.length) {
    return false;
  }
  return onChart === next.length || onChart === next.length - 1;
}

function lastCandle(candles: OhlcCandle[]): OhlcCandle | undefined {
  return candles[candles.length - 1];
}

function findBarByOpenTime(
  candles: OhlcCandle[],
  openTime: number,
): { index: number; bar: OhlcCandle } | null {
  for (let index = candles.length - 1; index >= 0; index -= 1) {
    const bar = candles[index];
    if (bar && bar.open_time === openTime) {
      return { index, bar };
    }
  }
  return null;
}

function barClosedChange(
  closedBarIndex: number,
  closedBar: OhlcCandle,
): CandleSnapshotChange {
  return {
    kind: 'bar_closed',
    closedBarIndex,
    closedBar,
    direction: candleDirection(closedBar),
  };
}

function tryCloseOnFormingAdvance(
  prev: OhlcCandle[],
  next: OhlcCandle[],
  state: ExchangeBarCloseState,
): { change: CandleSnapshotChange; state: ExchangeBarCloseState } | null {
  const prevLast = lastCandle(prev);
  const nextLast = lastCandle(next);
  if (!prevLast || !nextLast) {
    return null;
  }

  const trackedForming = state.lastFormingOpenTime ?? prevLast.open_time;
  if (nextLast.open_time <= trackedForming) {
    return null;
  }

  const closed =
    findBarByOpenTime(next, trackedForming) ??
    (next.length >= 2 && next[next.length - 2]?.open_time === trackedForming
      ? {
          index: next.length - 2,
          bar: next[next.length - 2] as OhlcCandle,
        }
      : (findBarByOpenTime(prev, trackedForming) ??
        (prevLast.open_time === trackedForming
          ? { index: prev.length - 1, bar: prevLast }
          : null)));

  if (!closed) {
    return null;
  }

  return {
    change: barClosedChange(closed.index, closed.bar),
    state: { lastFormingOpenTime: nextLast.open_time },
  };
}

/**
 * Classifies consecutive OHLC snapshots from the alert feed.
 * Only `bar_closed` should trigger candle-close sounds.
 */
export function detectCandleSnapshotChange(
  prev: OhlcCandle[],
  next: OhlcCandle[],
  state: ExchangeBarCloseState = createExchangeBarCloseState(),
): CandleSnapshotChange {
  return detectCandleSnapshotChangeWithState(prev, next, state).change;
}

/** Stateful detector for fixed-size rolling OHLC windows from the backend feed. */
export function detectCandleSnapshotChangeWithState(
  prev: OhlcCandle[],
  next: OhlcCandle[],
  state: ExchangeBarCloseState,
): { change: CandleSnapshotChange; state: ExchangeBarCloseState } {
  if (next.length === 0) {
    return { change: { kind: 'none' }, state };
  }

  const nextLast = lastCandle(next);
  if (!nextLast) {
    return { change: { kind: 'none' }, state };
  }

  if (prev.length === 0) {
    return {
      change: { kind: 'initial' },
      state: { lastFormingOpenTime: nextLast.open_time },
    };
  }

  const prevLast = lastCandle(prev);
  if (!prevLast) {
    return {
      change: { kind: 'series_refresh' },
      state: { lastFormingOpenTime: nextLast.open_time },
    };
  }

  if (canIncrementallyUpdateLastBar(prev, next)) {
    if (next.length === prev.length) {
      return {
        change: { kind: 'forming_update' },
        state: { lastFormingOpenTime: nextLast.open_time },
      };
    }

    const closedBarIndex = next.length - 2;
    const closedBar = next[closedBarIndex];
    if (!closedBar) {
      return {
        change: { kind: 'series_refresh' },
        state: { lastFormingOpenTime: nextLast.open_time },
      };
    }

    return {
      change: barClosedChange(closedBarIndex, closedBar),
      state: { lastFormingOpenTime: nextLast.open_time },
    };
  }

  const trackedForming = state.lastFormingOpenTime ?? prevLast.open_time;

  const advancedClose = tryCloseOnFormingAdvance(prev, next, state);
  if (advancedClose) {
    return advancedClose;
  }

  if (
    nextLast.open_time === trackedForming &&
    next.length === prev.length &&
    !ohlcCandlesEqual(prevLast, nextLast)
  ) {
    return {
      change: { kind: 'forming_update' },
      state: { lastFormingOpenTime: nextLast.open_time },
    };
  }

  return {
    change: { kind: 'series_refresh' },
    state: { lastFormingOpenTime: nextLast.open_time },
  };
}
