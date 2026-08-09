// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  HistogramSeries,
  LineSeries,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts';
import {
  MACD_HISTOGRAM_TINT_DOWN,
  MACD_HISTOGRAM_TINT_UP,
  MACD_LINE_COLOR,
  MACD_SIGNAL_LINE_COLOR,
  TP_DOWN,
  TP_UP,
} from '../../constants/colors';
import type { OhlcCandle } from '../load/chart.service';
import { buildMacdSeriesData } from '../indicators/indicator-data.util';
import { macdPeriodsForInterval } from '../indicators/macd-periods.util';
import type { MainSeriesLike } from './types';

export interface MacdRecipeRefs {
  histogramSeries: ISeriesApi<'Histogram'>;
  macdLineSeries: ISeriesApi<'Line'>;
  signalSeries: ISeriesApi<'Line'>;
  mainSeries: MainSeriesLike;
}

/** Creates MACD histogram, MACD line, and signal series on the chart. */
export function createMacdSeries(
  chart: IChartApi,
  _intervalApi: string,
): MacdRecipeRefs {
  void _intervalApi;
  const histogramSeries = chart.addSeries(HistogramSeries, { color: TP_UP });
  const macdLineSeries = chart.addSeries(LineSeries, {
    color: MACD_LINE_COLOR,
    lineWidth: 1,
    lastValueVisible: true,
    priceLineVisible: false,
  });
  const signalSeries = chart.addSeries(LineSeries, {
    color: MACD_SIGNAL_LINE_COLOR,
    lineWidth: 1,
    lastValueVisible: true,
    priceLineVisible: false,
  });
  return {
    histogramSeries,
    macdLineSeries,
    signalSeries,
    mainSeries: histogramSeries,
  };
}

function macdHistogramPoint(
  time: UTCTimestamp,
  value: number,
  prevValue: number,
): { time: UTCTimestamp; value: number; color: string } {
  const rising = value > prevValue;
  const positive = value >= 0;
  const color = positive
    ? rising
      ? TP_UP
      : MACD_HISTOGRAM_TINT_UP
    : rising
      ? MACD_HISTOGRAM_TINT_DOWN
      : TP_DOWN;
  return { time, value, color };
}

/** Sets macd data. */
export function setMacdData(
  refs: MacdRecipeRefs,
  candles: OhlcCandle[],
  intervalApi: string,
): void {
  const { fast, slow, signal } = macdPeriodsForInterval(intervalApi);
  const macdData = buildMacdSeriesData(candles, fast, slow, signal);
  const histogramData = macdData.histogram.map((p, i, arr) => {
    const prev = i > 0 ? arr[i - 1].value : p.value;
    return macdHistogramPoint(p.time as UTCTimestamp, p.value, prev);
  });
  refs.histogramSeries.setData(histogramData);
  refs.macdLineSeries.setData(macdData.macd);
  refs.signalSeries.setData(macdData.signal);
}

/** Updates or appends the last MACD point without rebuilding the full series. */
export function updateMacdLastBar(
  refs: MacdRecipeRefs,
  candles: OhlcCandle[],
  intervalApi: string,
  prevHistogramValue: number,
): void {
  if (candles.length === 0) {
    return;
  }
  const { fast, slow, signal } = macdPeriodsForInterval(intervalApi);
  const macdData = buildMacdSeriesData(candles, fast, slow, signal);
  const lastIndex = macdData.histogram.length - 1;
  const histogramLast = macdData.histogram[lastIndex];
  const macdLast = macdData.macd[lastIndex];
  const signalLast = macdData.signal[lastIndex];
  refs.histogramSeries.update(
    macdHistogramPoint(
      histogramLast.time as UTCTimestamp,
      histogramLast.value,
      prevHistogramValue,
    ),
  );
  refs.macdLineSeries.update(macdLast);
  refs.signalSeries.update(signalLast);
}
