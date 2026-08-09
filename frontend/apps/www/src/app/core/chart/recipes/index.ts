// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Shared chart recipes: series options + data builders used by on-screen
 * panes and export. Each recipe has createSeries(chart) and setData(refs, candles).
 */
export type { MainSeriesLike } from './types';
export {
  CANDLESTICK_OPTIONS,
  createPriceSeries,
  setPriceData,
  updatePriceLastBar,
  createPriceMaSeries,
  setPriceMaData,
  type PriceRecipeRefs,
  type PriceMaRecipeRefs,
} from './price';
export {
  createVolumeSeries,
  setVolumeData,
  updateVolumeLastBar,
  createCumulativeVolumeSeries,
  setCumulativeVolumeData,
  type VolumeRecipeRefs,
  type CumulativeVolumeRecipeRefs,
} from './volume';
export {
  createRsiSeries,
  setRsiData,
  updateRsiLastBar,
  createMfiSeries,
  setMfiData,
  updateMfiLastBar,
  createStochRsiSeries,
  setStochRsiData,
  createCipherBSeries,
  setCipherBData,
  createCmfSeries,
  setCmfData,
  createEomSeries,
  setEomData,
  type RsiRecipeRefs,
  type MfiRecipeRefs,
  type StochRsiRecipeRefs,
  type CipherBRecipeRefs,
  type CmfRecipeRefs,
  type EomRecipeRefs,
} from './oscillators';
export {
  createMacdSeries,
  setMacdData,
  updateMacdLastBar,
  type MacdRecipeRefs,
} from './macd';
export {
  createBollingerSeries,
  setBollingerData,
  type BollingerRecipeRefs,
} from './bands';
export {
  createAtrSeries,
  setAtrData,
  createAdxSeries,
  setAdxData,
  createBreakoutSeries,
  setBreakoutData,
  createVwapSeries,
  setVwapData,
  createNviPviSeries,
  setNviPviData,
  type AtrRecipeRefs,
  type AdxRecipeRefs,
  type BreakoutRecipeRefs,
  type VwapRecipeRefs,
  type NviPviRecipeRefs,
} from './trend';
export { buildChartForExport } from './export';
