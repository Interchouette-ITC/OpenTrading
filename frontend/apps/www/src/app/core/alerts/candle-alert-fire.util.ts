// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../chart/load/chart.service';
import { reversalKindLabel } from '../constants/alert-reversal.constants';
import type {
  AlertFiringPayload,
  CandleSoundAlert,
} from '../types/alert.types';
import { describeIndicatorFilters } from './alert-filter-label.util';
import { volumeForCandleAlertFire } from './alert-volume.util';
import { alertCloseSummaryLabel } from './alert-candle-source.util';
import type {
  CandleDirection,
  CandleSnapshotChange,
} from '../chart/price/candle-close.util';
import {
  detectReversalOnBar,
  reversalPatternsEnabled,
  type ReversalMatch,
} from '../pattern/reversal.util';

export interface CandleAlertFireDecision {
  soundId: string;
  summary: string;
  payload: AlertFiringPayload;
  volume: number;
}

export interface ResolveCandleAlertFireInput {
  alert: CandleSoundAlert;
  change: CandleSnapshotChange;
  candles: OhlcCandle[];
  evaluationCandles: OhlcCandle[];
  barIndex: number;
  filtersPassed: boolean;
  formingBarOpenTime?: number | null;
}

/** Picks sound + history payload for a closed bar; null when nothing should play. */
export function resolveCandleAlertFire(
  input: ResolveCandleAlertFireInput,
): CandleAlertFireDecision | null {
  const {
    alert,
    change,
    evaluationCandles,
    barIndex,
    filtersPassed,
    formingBarOpenTime,
  } = input;
  if (change.kind !== 'bar_closed' || !change.direction) {
    return null;
  }

  const filters = alert.filters ?? [];
  if (filters.length > 0 && !filtersPassed) {
    return null;
  }

  const reversal = matchReversal(alert, evaluationCandles, barIndex);
  const overridesDirection = alert.reversalOverridesDirection !== false;
  const reversalOverride = Boolean(
    reversal && overridesDirection && alert.soundReversalId,
  );

  let soundId: string | null;
  let summarySuffix: string | undefined;

  if (reversalOverride) {
    soundId = alert.soundReversalId ?? null;
    summarySuffix = reversal ? reversalKindLabel(reversal.code) : undefined;
  } else {
    soundId = soundIdForDirection(alert, change.direction);
  }

  if (!soundId) {
    return null;
  }

  const volume = volumeForCandleAlertFire(
    alert,
    change.direction,
    reversalOverride,
  );

  const filterSummary =
    filters.length > 0 ? describeIndicatorFilters(filters) : undefined;
  const parts = [
    alertCloseSummaryLabel(
      alert.interval,
      alert.candleSource,
      change.direction,
    ),
    summarySuffix,
    filterSummary,
  ].filter((part): part is string => Boolean(part));

  const payload: AlertFiringPayload = {
    direction: change.direction,
    interval: alert.interval,
    candleSource: alert.candleSource,
    soundId,
    close: change.closedBar?.close,
    open: change.closedBar?.open,
    closedBarOpenTime: change.closedBar?.open_time,
    formingBarOpenTime: formingBarOpenTime ?? undefined,
    filtersPassed: filters.length > 0 ? true : undefined,
    reversalKind: reversal?.code,
    reversalPattern: reversal?.patternId,
  };

  return {
    soundId,
    summary: parts.join(' · '),
    payload,
    volume,
  };
}

function matchReversal(
  alert: CandleSoundAlert,
  candles: OhlcCandle[],
  barIndex: number,
): ReversalMatch | null {
  const patterns = alert.reversalPatterns ?? [];
  if (!alert.soundReversalId || !reversalPatternsEnabled(patterns)) {
    return null;
  }
  return detectReversalOnBar(candles, barIndex, patterns);
}

function soundIdForDirection(
  alert: CandleSoundAlert,
  direction: CandleDirection,
): string | null {
  if (direction === 'up') {
    return alert.playOnUp ? alert.soundUpId : null;
  }
  if (direction === 'down') {
    return alert.playOnDown ? alert.soundDownId : null;
  }
  if (direction === 'flat') {
    return alert.playOnFlat ? alert.soundFlatId : null;
  }
  return null;
}
