// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { AlertOperator, IndicatorFilter } from '../types/alert.types';
import { describeIndicatorFilter } from './alert-filter-label.util';

/** Returns true when `current` satisfies `op` against `threshold`. */
export function compareAlertValue(
  op: AlertOperator,
  current: number,
  threshold: number,
  previous?: number,
): boolean {
  if (!Number.isFinite(current)) return false;

  switch (op) {
    case 'gt':
      return current > threshold;
    case 'gte':
      return current >= threshold;
    case 'lt':
      return current < threshold;
    case 'lte':
      return current <= threshold;
    case 'eq':
      return current === threshold;
    case 'crosses_above':
      if (previous === undefined || !Number.isFinite(previous)) return false;
      return previous <= threshold && current > threshold;
    case 'crosses_below':
      if (previous === undefined || !Number.isFinite(previous)) return false;
      return previous >= threshold && current < threshold;
    default:
      return false;
  }
}

export interface IndicatorFilterEvaluation {
  filter: IndicatorFilter;
  current: number | null;
  previous: number | null;
  passed: boolean;
  label: string;
}

/** Evaluates one indicator filter against current and optional previous snapshot values. */
export function evaluateIndicatorFilter(
  filter: IndicatorFilter,
  currentValues: Record<string, number>,
  previousValues?: Record<string, number>,
): IndicatorFilterEvaluation {
  const current = currentValues[filter.output] ?? null;
  const previous = previousValues?.[filter.output] ?? null;
  const passed =
    current !== null &&
    compareAlertValue(filter.op, current, filter.value, previous ?? undefined);

  return {
    filter,
    current,
    previous,
    passed,
    label: describeIndicatorFilter(filter),
  };
}
