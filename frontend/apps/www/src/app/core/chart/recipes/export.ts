// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { LineStyle, type IChartApi } from 'lightweight-charts';
import {
  CHART_REF_LINE_COLOR,
  CHART_REF_LINE_MID_COLOR,
} from '../../constants/colors';
import {
  INDICATOR_MID_LEVEL,
  INDICATOR_OVERBOUGHT_LEVEL,
} from '../../constants/chart.constants';
import {
  MFI_ZONE_HIGH,
  MFI_ZONE_LOW,
  RSI_ZONE_HIGH,
  RSI_ZONE_LOW,
  STOCH_RSI_ZONE_HIGH,
  STOCH_RSI_ZONE_LOW,
  WT_ZONE_HIGH,
  WT_ZONE_LOW,
} from '../../constants/indicator.constants';
import type { OhlcCandle } from '../load/chart.service';
import type { ExportableChartType } from '../../types/center-chart.types';
import { PriceCandleMode } from '../../types/center-chart.types';
import { attachIndicatorZoneBand } from '../indicators/indicator-zone-band-primitive';
import { createBollingerSeries, setBollingerData } from './bands';
import { createMacdSeries, setMacdData } from './macd';
import {
  createCipherBSeries,
  createCmfSeries,
  createEomSeries,
  createMfiSeries,
  createRsiSeries,
  createStochRsiSeries,
  setCipherBData,
  setCmfData,
  setEomData,
  setMfiData,
  setRsiData,
  setStochRsiData,
} from './oscillators';
import {
  createPriceMaSeries,
  createPriceSeries,
  setPriceData,
  setPriceMaData,
} from './price';
import {
  createAdxSeries,
  createAtrSeries,
  createBreakoutSeries,
  createNviPviSeries,
  createVwapSeries,
  setAdxData,
  setAtrData,
  setBreakoutData,
  setNviPviData,
  setVwapData,
} from './trend';
import type { MainSeriesLike } from './types';
import {
  createCumulativeVolumeSeries,
  createVolumeSeries,
  setCumulativeVolumeData,
  setVolumeData,
} from './volume';

const REF_LINE_OPTS = {
  lineStyle: LineStyle.Dashed,
  lineWidth: 2 as const,
  color: CHART_REF_LINE_COLOR,
  axisLabelVisible: false,
};
const REF_LINE_OPTS_MID = {
  lineStyle: LineStyle.Dashed,
  lineWidth: 2 as const,
  color: CHART_REF_LINE_MID_COLOR,
  axisLabelVisible: false,
};

/** Builds chart series for export from candles and returns the main series handle. */
export function buildChartForExport(
  chartType: ExportableChartType,
  chart: IChartApi,
  candles: OhlcCandle[],
  intervalApi?: string,
): MainSeriesLike | null {
  const interval = intervalApi ?? '1d';
  switch (chartType) {
    case 'price': {
      const refs = createPriceSeries(chart);
      setPriceData(refs, candles, PriceCandleMode.HeikinAshi);
      return refs.mainSeries;
    }
    case 'priceMa': {
      const refs = createPriceMaSeries(chart);
      setPriceMaData(refs, candles);
      return refs.mainSeries;
    }
    case 'volume': {
      const refs = createVolumeSeries(chart);
      setVolumeData(refs, candles);
      return refs.mainSeries;
    }
    case 'rsi': {
      const refs = createRsiSeries(chart);
      attachIndicatorZoneBand(refs.lineSeries, RSI_ZONE_LOW, RSI_ZONE_HIGH);
      setRsiData(refs, candles);
      refs.lineSeries.createPriceLine({
        price: RSI_ZONE_HIGH,
        ...REF_LINE_OPTS,
      });
      refs.lineSeries.createPriceLine({
        price: RSI_ZONE_LOW,
        ...REF_LINE_OPTS,
      });
      refs.lineSeries.createPriceLine({
        price: INDICATOR_MID_LEVEL,
        ...REF_LINE_OPTS_MID,
      });
      return refs.mainSeries;
    }
    case 'mfi': {
      const refs = createMfiSeries(chart);
      attachIndicatorZoneBand(refs.lineSeries, MFI_ZONE_LOW, MFI_ZONE_HIGH);
      setMfiData(refs, candles);
      refs.lineSeries.createPriceLine({
        price: INDICATOR_OVERBOUGHT_LEVEL,
        ...REF_LINE_OPTS,
      });
      refs.lineSeries.createPriceLine({
        price: MFI_ZONE_LOW,
        ...REF_LINE_OPTS,
      });
      refs.lineSeries.createPriceLine({
        price: INDICATOR_MID_LEVEL,
        ...REF_LINE_OPTS_MID,
      });
      return refs.mainSeries;
    }
    case 'stochRsi': {
      const refs = createStochRsiSeries(chart);
      attachIndicatorZoneBand(
        refs.kSeries,
        STOCH_RSI_ZONE_LOW,
        STOCH_RSI_ZONE_HIGH,
      );
      setStochRsiData(refs, candles);
      refs.dSeries.createPriceLine({
        price: STOCH_RSI_ZONE_HIGH,
        ...REF_LINE_OPTS,
      });
      refs.dSeries.createPriceLine({
        price: STOCH_RSI_ZONE_LOW,
        ...REF_LINE_OPTS,
      });
      refs.dSeries.createPriceLine({
        price: INDICATOR_MID_LEVEL,
        ...REF_LINE_OPTS_MID,
      });
      return refs.mainSeries;
    }
    case 'macd': {
      const refs = createMacdSeries(chart, interval);
      setMacdData(refs, candles, interval);
      return refs.mainSeries;
    }
    case 'bollinger': {
      const refs = createBollingerSeries(chart);
      setBollingerData(refs, candles);
      return refs.mainSeries;
    }
    case 'atr': {
      const refs = createAtrSeries(chart);
      setAtrData(refs, candles);
      return refs.mainSeries;
    }
    case 'adx': {
      const refs = createAdxSeries(chart);
      setAdxData(refs, candles);
      return refs.mainSeries;
    }
    case 'cipherB': {
      const refs = createCipherBSeries(chart);
      attachIndicatorZoneBand(refs.wt1Series, WT_ZONE_LOW, WT_ZONE_HIGH);
      setCipherBData(refs, candles);
      refs.wt1Series.createPriceLine({
        price: 0,
        ...REF_LINE_OPTS_MID,
      });
      return refs.mainSeries;
    }
    case 'cmf': {
      const refs = createCmfSeries(chart);
      setCmfData(refs, candles);
      refs.lineSeries.createPriceLine({
        price: 0,
        ...REF_LINE_OPTS_MID,
      });
      return refs.mainSeries;
    }
    case 'breakout': {
      const refs = createBreakoutSeries(chart);
      setBreakoutData(refs, candles);
      return refs.mainSeries;
    }
    case 'cumulativeVolume': {
      const refs = createCumulativeVolumeSeries(chart);
      setCumulativeVolumeData(refs, candles);
      return refs.mainSeries;
    }
    case 'vwap': {
      const refs = createVwapSeries(chart);
      setVwapData(refs, candles);
      return refs.mainSeries;
    }
    case 'eom': {
      const refs = createEomSeries(chart);
      setEomData(refs, candles);
      refs.lineSeries.createPriceLine({
        price: 0,
        ...REF_LINE_OPTS_MID,
      });
      return refs.mainSeries;
    }
    case 'nviPvi': {
      const refs = createNviPviSeries(chart);
      setNviPviData(refs, candles);
      return refs.mainSeries;
    }
    default:
      return null;
  }
}
