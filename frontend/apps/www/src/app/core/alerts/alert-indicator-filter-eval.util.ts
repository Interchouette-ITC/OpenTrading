// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../chart/load/chart.service';
import type { IndicatorFilter } from '../types/alert.types';
import { snapshotForFilters, snapshotValue } from '../chart/indicators/indicator-snapshot.util';
import {
  evaluateIndicatorFilter,
  type IndicatorFilterEvaluation,
} from './alert-condition.util';

/** Evaluates indicator filters on the evaluation OHLC series at one bar index. */
export function evaluateIndicatorFiltersOnBar(
  evaluationCandles: OhlcCandle[],
  filters: IndicatorFilter[],
  barIndex: number,
): { passed: boolean; results: IndicatorFilterEvaluation[] } {
  if (filters.length === 0) {
    return { passed: true, results: [] };
  }

  const index = Math.max(0, Math.min(barIndex, evaluationCandles.length - 1));
  const current = snapshotForFilters(evaluationCandles, filters, index);
  const previous =
    index > 0
      ? snapshotForFilters(evaluationCandles, filters, index - 1)
      : undefined;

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
    passed: results.every((result) => result.passed),
    results,
  };
}
