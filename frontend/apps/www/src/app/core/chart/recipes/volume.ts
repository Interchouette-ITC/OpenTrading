// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  HistogramSeries,
  LineSeries,
  type IChartApi,
  type ISeriesApi,
} from 'lightweight-charts';
import {
  MACD_LINE_COLOR,
  TP_DOWN,
  TP_UP,
  VOLUME_MA_LINE_COLOR,
} from '../../constants/colors';
import { VOLUME_MA_PERIOD } from '../../constants/indicator.constants';
import type { OhlcCandle } from '../load/chart.service';
import {
  buildCumulativeVolumeSeriesData,
  buildVolumeHistogramData,
  buildVolumeSmaLineData,
} from '../indicators/indicator-data.util';
import type { MainSeriesLike } from './types';

const VOLUME_HISTOGRAM_OPTIONS = {
  color: TP_UP,
  priceFormat: { type: 'volume' as const },
  autoscaleInfoProvider: (
    original: () => {
      priceRange: { minValue: number; maxValue: number };
      margins?: unknown;
    } | null,
  ) => {
    const info = original();
    if (info?.priceRange) {
      info.priceRange.minValue = Math.max(0, info.priceRange.minValue);
    }
    return info;
  },
};

export interface VolumeRecipeRefs {
  histogramSeries: ISeriesApi<'Histogram'>;
  maSeries: ISeriesApi<'Line'> | null;
  mainSeries: MainSeriesLike;
}

/** Creates volume series. */
export function createVolumeSeries(chart: IChartApi): VolumeRecipeRefs {
  const histogramSeries = chart.addSeries(
    HistogramSeries,
    VOLUME_HISTOGRAM_OPTIONS,
  );
  const maSeries = chart.addSeries(LineSeries, {
    color: VOLUME_MA_LINE_COLOR,
    lineWidth: 1,
    priceFormat: { type: 'volume' },
    lastValueVisible: false,
    priceLineVisible: false,
  });
  return { histogramSeries, maSeries, mainSeries: histogramSeries };
}

/** Sets volume data. */
export function setVolumeData(
  refs: VolumeRecipeRefs,
  candles: OhlcCandle[],
): void {
  const points = buildVolumeHistogramData(candles);
  refs.histogramSeries.setData(points);
  const volumeMa = buildVolumeSmaLineData(candles, VOLUME_MA_PERIOD);
  if (volumeMa.length > 0 && refs.maSeries) {
    refs.maSeries.setData(volumeMa);
  }
}

/** Updates or appends the last volume bar without rebuilding the full series. */
export function updateVolumeLastBar(
  refs: VolumeRecipeRefs,
  candles: OhlcCandle[],
): void {
  if (candles.length === 0) {
    return;
  }
  const points = buildVolumeHistogramData(candles);
  refs.histogramSeries.update(points[points.length - 1]);
  const volumeMa = buildVolumeSmaLineData(candles, VOLUME_MA_PERIOD);
  if (volumeMa.length > 0 && refs.maSeries) {
    refs.maSeries.update(volumeMa[volumeMa.length - 1]);
  }
}

export interface CumulativeVolumeRecipeRefs {
  obvSeries: ISeriesApi<'Line'>;
  adSeries: ISeriesApi<'Line'>;
  vptSeries: ISeriesApi<'Line'>;
  mainSeries: MainSeriesLike;
}

/** Creates cumulative volume series. */
export function createCumulativeVolumeSeries(
  chart: IChartApi,
): CumulativeVolumeRecipeRefs {
  const obvSeries = chart.addSeries(LineSeries, {
    color: TP_UP,
    lineWidth: 2,
  });
  const adSeries = chart.addSeries(LineSeries, {
    color: MACD_LINE_COLOR,
    lineWidth: 2,
  });
  const vptSeries = chart.addSeries(LineSeries, {
    color: TP_DOWN,
    lineWidth: 2,
  });
  return {
    obvSeries,
    adSeries,
    vptSeries,
    mainSeries: obvSeries,
  };
}

/** Sets cumulative volume data. */
export function setCumulativeVolumeData(
  refs: CumulativeVolumeRecipeRefs,
  candles: OhlcCandle[],
): void {
  const { obv, ad, vpt } = buildCumulativeVolumeSeriesData(candles);
  if (obv.length > 0) refs.obvSeries.setData(obv);
  if (ad.length > 0) refs.adSeries.setData(ad);
  if (vpt.length > 0) refs.vptSeries.setData(vpt);
}
