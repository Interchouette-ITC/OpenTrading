// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { AlertOperator, IndicatorFilter } from '../types/alert.types';
import {
  indicatorCatalogEntry,
  indicatorOutputLabel,
} from '../constants/alert-indicator.catalog';

export const ALERT_OPERATOR_LABELS: Record<AlertOperator, string> = {
  gt: 'above',
  gte: 'at or above',
  lt: 'below',
  lte: 'at or below',
  crosses_above: 'crosses above',
  crosses_below: 'crosses below',
  eq: 'equals',
};

/** One-line trader-readable description of a filter row. */
export function describeIndicatorFilter(filter: IndicatorFilter): string {
  const entry = indicatorCatalogEntry(filter.indicatorId);
  const indicatorLabel = entry?.label ?? filter.indicatorId;
  const outputLabel = indicatorOutputLabel(filter.indicatorId, filter.output);
  const op = ALERT_OPERATOR_LABELS[filter.op] ?? filter.op;
  const value =
    Number.isInteger(filter.value) || Math.abs(filter.value) >= 1
      ? filter.value.toString()
      : filter.value.toFixed(2);
  const period = filter.period !== undefined ? ` (${filter.period})` : '';
  return `${indicatorLabel} ${outputLabel}${period} ${op} ${value}`;
}

/** Describe indicator filters. */
export function describeIndicatorFilters(filters: IndicatorFilter[]): string {
  if (filters.length === 0) return 'Always (no indicator gates)';
  return filters.map(describeIndicatorFilter).join(' · ');
}
