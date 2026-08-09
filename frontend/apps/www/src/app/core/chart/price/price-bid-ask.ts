// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  LineStyle,
  type IPriceLine,
  type ISeriesApi,
} from 'lightweight-charts';
import { MACD_LINE_COLOR, TP_ASK, TP_DOWN, TP_UP } from '../../constants/colors';
import type { OhlcCandle } from '../load/chart.service';

export type BidAskLineState = {
  bidLineRef: IPriceLine | null;
  askLineRef: IPriceLine | null;
  bidAskSeries: ISeriesApi<'Candlestick'> | ISeriesApi<'Line'> | null;
};

/** Clears bid ask lines. */
export function clearBidAskLines(state: BidAskLineState): void {
  if (state.bidLineRef && state.bidAskSeries) {
    state.bidAskSeries.removePriceLine(state.bidLineRef);
    state.bidLineRef = null;
  }
  if (state.askLineRef && state.bidAskSeries) {
    state.bidAskSeries.removePriceLine(state.askLineRef);
    state.askLineRef = null;
  }
  state.bidAskSeries = null;
}

/** Updates bid ask lines. */
export function updateBidAskLines(
  state: BidAskLineState,
  series: ISeriesApi<'Candlestick'> | null,
  bidPrice: number | null | undefined,
  askPrice: number | null | undefined,
  axisLabelTextColor: string,
): void {
  clearBidAskLines(state);
  state.bidAskSeries = series;
  if (!series) return;
  if (bidPrice != null && Number.isFinite(bidPrice)) {
    state.bidLineRef = series.createPriceLine({
      price: bidPrice,
      color: MACD_LINE_COLOR,
      lineWidth: 1,
      lineStyle: LineStyle.Solid,
      axisLabelVisible: false,
    });
  }
  if (askPrice != null && Number.isFinite(askPrice)) {
    state.askLineRef = series.createPriceLine({
      price: askPrice,
      color: TP_ASK,
      lineWidth: 1,
      lineStyle: LineStyle.Dotted,
      axisLabelVisible: true,
      title: '',
      axisLabelColor: TP_ASK,
      axisLabelTextColor,
    });
  }
}

/** Applies price line color. */
export function applyPriceLineColor(
  series: ISeriesApi<'Candlestick'> | null,
  candles: OhlcCandle[],
  lastPrice: number | null | undefined,
): void {
  if (candles.length === 0 || !series) return;
  const last = candles[candles.length - 1];
  const prevClose =
    candles.length >= 2 ? candles[candles.length - 2].close : last.open;
  const rising =
    lastPrice != null && Number.isFinite(lastPrice)
      ? lastPrice >= last.close
      : last.close >= prevClose;
  series.applyOptions({
    priceLineColor: rising ? TP_UP : TP_DOWN,
  });
}
