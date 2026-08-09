// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  PRECOMPUTE_INTERVALS,
  chartTimeframeToInterval,
} from './timeframe.types';

export { PRECOMPUTE_INTERVALS, chartTimeframeToInterval };

export type PrecomputeInterval = (typeof PRECOMPUTE_INTERVALS)[number];

export type PrecomputeCurrentValueKind =
  | 'candles'
  | 'macd'
  | 'rsi'
  | 'mfi'
  | 'volume';

export interface PrecomputeIntervalConfig {
  /** Interval chips: full history for checked timeframes. */
  candles: string[];
  macd: string[];
  rsi: string[];
  mfi: string[];
  volume: string[];
  /** When true, also include the latest reading for the chart timeframe (in addition to chip intervals). */
  candlesCurrentValue: boolean;
  macdCurrentValue: boolean;
  rsiCurrentValue: boolean;
  mfiCurrentValue: boolean;
  volumeCurrentValue: boolean;
}

export interface PrecomputeBlockToggles {
  includePerformancePanel: boolean;
  includeTrends: boolean;
  includeFeedSnapshot: boolean;
  includeOrderBook: boolean;
}

export interface PrecomputeConfig {
  intervals: PrecomputeIntervalConfig;
  blocks: PrecomputeBlockToggles;
}

function defaultCurrentValueFlags(): Pick<
  PrecomputeIntervalConfig,
  | 'candlesCurrentValue'
  | 'macdCurrentValue'
  | 'rsiCurrentValue'
  | 'mfiCurrentValue'
  | 'volumeCurrentValue'
> {
  return {
    candlesCurrentValue: false,
    macdCurrentValue: false,
    rsiCurrentValue: false,
    mfiCurrentValue: false,
    volumeCurrentValue: false,
  };
}

function defaultIntervals(): PrecomputeIntervalConfig {
  return {
    candles: [],
    macd: [],
    rsi: [],
    mfi: [],
    volume: [],
    ...defaultCurrentValueFlags(),
  };
}

function normalizeCurrentValueFlags(
  intervals: Partial<PrecomputeIntervalConfig>,
): Pick<
  PrecomputeIntervalConfig,
  | 'candlesCurrentValue'
  | 'macdCurrentValue'
  | 'rsiCurrentValue'
  | 'mfiCurrentValue'
  | 'volumeCurrentValue'
> {
  const d = defaultCurrentValueFlags();
  return {
    candlesCurrentValue:
      typeof intervals.candlesCurrentValue === 'boolean'
        ? intervals.candlesCurrentValue
        : d.candlesCurrentValue,
    macdCurrentValue:
      typeof intervals.macdCurrentValue === 'boolean'
        ? intervals.macdCurrentValue
        : d.macdCurrentValue,
    rsiCurrentValue:
      typeof intervals.rsiCurrentValue === 'boolean'
        ? intervals.rsiCurrentValue
        : d.rsiCurrentValue,
    mfiCurrentValue:
      typeof intervals.mfiCurrentValue === 'boolean'
        ? intervals.mfiCurrentValue
        : d.mfiCurrentValue,
    volumeCurrentValue:
      typeof intervals.volumeCurrentValue === 'boolean'
        ? intervals.volumeCurrentValue
        : d.volumeCurrentValue,
  };
}

/** Default block toggles: performance panel on; trends and feed off. */
export function defaultBlockToggles(): PrecomputeBlockToggles {
  return {
    includePerformancePanel: true,
    includeTrends: false,
    includeFeedSnapshot: false,
    includeOrderBook: false,
  };
}

/** Fills missing block booleans with {@link defaultBlockToggles} defaults. */
export function normalizeBlockToggles(
  blocks: Partial<PrecomputeBlockToggles> | undefined,
): PrecomputeBlockToggles {
  const d = defaultBlockToggles();
  return {
    includePerformancePanel:
      typeof blocks?.includePerformancePanel === 'boolean'
        ? blocks.includePerformancePanel
        : d.includePerformancePanel,
    includeTrends:
      typeof blocks?.includeTrends === 'boolean'
        ? blocks.includeTrends
        : d.includeTrends,
    includeFeedSnapshot:
      typeof blocks?.includeFeedSnapshot === 'boolean'
        ? blocks.includeFeedSnapshot
        : d.includeFeedSnapshot,
    includeOrderBook:
      typeof blocks?.includeOrderBook === 'boolean'
        ? blocks.includeOrderBook
        : d.includeOrderBook,
  };
}

/** Default config: no intervals; only the daily performance panel block is enabled. */
export function defaultPrecomputeConfig(): PrecomputeConfig {
  return {
    intervals: defaultIntervals(),
    blocks: defaultBlockToggles(),
  };
}

/** True if config matches {@link defaultPrecomputeConfig}. */
export function isDefaultPrecomputeConfig(c: PrecomputeConfig): boolean {
  const d = defaultPrecomputeConfig();
  const empty =
    c.intervals.candles.length === 0 &&
    c.intervals.macd.length === 0 &&
    c.intervals.rsi.length === 0 &&
    c.intervals.mfi.length === 0 &&
    c.intervals.volume.length === 0;
  const defaultCurrentValue =
    !c.intervals.candlesCurrentValue &&
    !c.intervals.macdCurrentValue &&
    !c.intervals.rsiCurrentValue &&
    !c.intervals.mfiCurrentValue &&
    !c.intervals.volumeCurrentValue;
  const defaultBlocks =
    c.blocks.includeTrends === d.blocks.includeTrends &&
    c.blocks.includePerformancePanel === d.blocks.includePerformancePanel &&
    c.blocks.includeFeedSnapshot === d.blocks.includeFeedSnapshot &&
    c.blocks.includeOrderBook === d.blocks.includeOrderBook;
  return empty && defaultBlocks && defaultCurrentValue;
}

/** Adds current chart interval to each interval list if missing. Use for UI default (e.g. modal open / reset) so current timeframe appears checked. */
export function withCurrentTimeframeDefault(
  config: PrecomputeConfig,
  currentTimeframe: string,
): PrecomputeConfig {
  const interval = chartTimeframeToInterval(currentTimeframe);
  if (!interval) return config;
  const addIfMissing = (arr: string[]): string[] =>
    arr.includes(interval) ? arr : [...arr, interval].sort();
  return {
    intervals: {
      candles: addIfMissing(config.intervals.candles),
      macd: addIfMissing(config.intervals.macd),
      rsi: addIfMissing(config.intervals.rsi),
      mfi: addIfMissing(config.intervals.mfi),
      volume: addIfMissing(config.intervals.volume),
      ...normalizeCurrentValueFlags(config.intervals),
    },
    blocks: config.blocks,
  };
}

/** Normalizes block toggles and current-value flags for the API request. */
export function precomputeConfigForRequest(
  config: PrecomputeConfig,
  _chartTimeframe: string,
): PrecomputeConfig {
  void _chartTimeframe;
  return {
    intervals: {
      candles: [...config.intervals.candles],
      macd: [...config.intervals.macd],
      rsi: [...config.intervals.rsi],
      mfi: [...config.intervals.mfi],
      volume: [...config.intervals.volume],
      ...normalizeCurrentValueFlags(config.intervals),
    },
    blocks: normalizeBlockToggles(config.blocks),
  };
}

/** Returns a copy with normalized block toggles and cloned interval arrays. */
export function normalizePrecomputeConfig(
  config: PrecomputeConfig,
): PrecomputeConfig {
  return {
    intervals: {
      candles: [...config.intervals.candles],
      macd: [...config.intervals.macd],
      rsi: [...config.intervals.rsi],
      mfi: [...config.intervals.mfi],
      volume: [...config.intervals.volume],
      ...normalizeCurrentValueFlags(config.intervals),
    },
    blocks: normalizeBlockToggles(config.blocks),
  };
}
