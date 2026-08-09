// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable } from '@angular/core';
import type { OhlcCandle } from '../load/chart.service';
import type { IndicatorFilter } from '../../types/alert.types';
import {
  buildIndicatorSnapshot,
  snapshotForFilters,
  snapshotValue,
  type IndicatorSnapshot,
  type SnapshotOptions,
} from './indicator-snapshot.util';
import {
  evaluateIndicatorFilter,
  type IndicatorFilterEvaluation,
} from '../../alerts/alert-condition.util';

export interface IndicatorSnapshotResult {
  barIndex: number;
  snapshot: IndicatorSnapshot;
  previousSnapshot: IndicatorSnapshot | null;
}

/** Builds indicator snapshots and evaluates filters against candle bars. */
@Injectable({
  providedIn: 'root',
})
export class IndicatorSnapshotService {
  /** Full catalog snapshot at the last (or specified) bar. */
  compute(
    candles: OhlcCandle[],
    options: SnapshotOptions = {},
  ): IndicatorSnapshot {
    return buildIndicatorSnapshot(candles, options);
  }

  /** Current and previous bar snapshots for cross operators. */
  computeWithPrevious(
    candles: OhlcCandle[],
    options: SnapshotOptions = {},
  ): IndicatorSnapshotResult | null {
    if (candles.length === 0) return null;
    const barIndex =
      options.barIndex !== undefined ? options.barIndex : candles.length - 1;
    const snapshot = buildIndicatorSnapshot(candles, {
      ...options,
      barIndex,
    });
    const previousSnapshot =
      barIndex > 0
        ? buildIndicatorSnapshot(candles, {
            ...options,
            barIndex: barIndex - 1,
          })
        : null;
    return { barIndex, snapshot, previousSnapshot };
  }

  /** Evaluates indicator filters against OHLC at the last bar. */
  evaluateFilters(
    candles: OhlcCandle[],
    filters: IndicatorFilter[],
    barIndex?: number,
  ): { passed: boolean; results: IndicatorFilterEvaluation[] } {
    if (filters.length === 0) {
      return { passed: true, results: [] };
    }
    const index =
      barIndex !== undefined ? barIndex : Math.max(0, candles.length - 1);
    const current = snapshotForFilters(candles, filters, index);
    const previous =
      index > 0 ? snapshotForFilters(candles, filters, index - 1) : undefined;

    const results = filters.map((filter) => {
      const cur = snapshotValue(current, filter.indicatorId, filter.output);
      const prev = previous
        ? snapshotValue(previous, filter.indicatorId, filter.output)
        : null;
      return evaluateIndicatorFilter(
        filter,
        cur !== null ? { [filter.output]: cur } : {},
        prev !== null ? { [filter.output]: prev } : undefined,
      );
    });

    return {
      passed: results.every((r) => r.passed),
      results,
    };
  }
}
