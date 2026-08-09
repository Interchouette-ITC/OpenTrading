// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { LineSeries, type IChartApi, type ISeriesApi } from 'lightweight-charts';
import {
  BOLLINGER_MIDDLE_COLOR,
  BOLLINGER_UPPER_LOWER_COLOR,
} from '../../constants/colors';
import type { OhlcCandle } from '../load/chart.service';
import { buildBollingerBands } from '../indicators/indicator-data.util';
import type { MainSeriesLike } from './types';

export interface BollingerRecipeRefs {
  upperSeries: ISeriesApi<'Line'>;
  middleSeries: ISeriesApi<'Line'>;
  lowerSeries: ISeriesApi<'Line'>;
  mainSeries: MainSeriesLike;
}

/** Creates bollinger series. */
export function createBollingerSeries(chart: IChartApi): BollingerRecipeRefs {
  const upperSeries = chart.addSeries(LineSeries, {
    color: BOLLINGER_UPPER_LOWER_COLOR,
    lineWidth: 1,
  });
  const middleSeries = chart.addSeries(LineSeries, {
    color: BOLLINGER_MIDDLE_COLOR,
    lineWidth: 2,
  });
  const lowerSeries = chart.addSeries(LineSeries, {
    color: BOLLINGER_UPPER_LOWER_COLOR,
    lineWidth: 1,
  });
  return {
    upperSeries,
    middleSeries,
    lowerSeries,
    mainSeries: upperSeries,
  };
}

/** Sets bollinger data. */
export function setBollingerData(
  refs: BollingerRecipeRefs,
  candles: OhlcCandle[],
): void {
  const { upper, middle, lower } = buildBollingerBands(candles);
  refs.upperSeries.setData(upper);
  refs.middleSeries.setData(middle);
  refs.lowerSeries.setData(lower);
}
