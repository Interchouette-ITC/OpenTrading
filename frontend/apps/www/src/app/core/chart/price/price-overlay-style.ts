// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { LineStyle } from 'lightweight-charts';
import {
  PATTERN_INVALIDATION_COLOR,
  PATTERN_LEVEL_COLOR,
  PATTERN_SHAPE_BEARISH_COLOR,
  PATTERN_SHAPE_BULLISH_COLOR,
  PATTERN_SHAPE_NEUTRAL_COLOR,
  PATTERN_TARGET_COLOR,
  PLAN_ENTRY_COLOR,
  PLAN_INVALIDATION_COLOR,
  PLAN_TARGET_BEARISH_COLOR,
  PLAN_TARGET_BULLISH_COLOR,
} from '../../constants/colors';
import type { PriceOverlay } from '../../pattern/pattern-recognition.service';
import { isPlanDirectionBearish } from '../../pattern/trading-plan-price.util';

/** Pattern trendline line style. */
export function patternTrendlineLineStyle(
  label: string | undefined,
): LineStyle {
  const normalized = (label ?? '').toLowerCase();
  if (
    normalized.includes('projection') ||
    normalized.includes('target') ||
    normalized.includes('measured')
  ) {
    return LineStyle.Dashed;
  }
  return LineStyle.Solid;
}

/** Reco level line style. */
export function recoLevelLineStyle(title: string): LineStyle {
  const normalized = title.toLowerCase();
  if (
    normalized.includes('neckline') ||
    normalized.includes('support') ||
    normalized.includes('resistance') ||
    normalized.includes('boundary') ||
    normalized.includes('range')
  ) {
    return LineStyle.Solid;
  }
  return LineStyle.Dotted;
}

/** Reco level line width. */
export function recoLevelLineWidth(title: string): 1 | 2 | 3 | 4 {
  return title.toLowerCase().includes('neckline') ? 2 : 1;
}

/** Pattern shape color for bias. */
export function patternShapeColorForBias(bias: string | undefined): string {
  const normalized = (bias ?? 'neutral').toLowerCase();
  if (normalized === 'bullish') {
    return PATTERN_SHAPE_BULLISH_COLOR;
  }
  if (normalized === 'bearish') {
    return PATTERN_SHAPE_BEARISH_COLOR;
  }
  return PATTERN_SHAPE_NEUTRAL_COLOR;
}

/** Pattern overlay style. */
export function patternOverlayStyle(overlay: PriceOverlay): {
  color: string;
  lineStyle: LineStyle;
  lineWidth: 1 | 2 | 3 | 4;
  title: string;
} {
  const title = overlay.axisLabel ?? overlay.kind;
  if (overlay.source === 'plan') {
    if (overlay.kind === 'target') {
      const color = isPlanDirectionBearish(overlay.planDirection)
        ? PLAN_TARGET_BEARISH_COLOR
        : PLAN_TARGET_BULLISH_COLOR;
      return {
        color,
        lineStyle: LineStyle.Solid,
        lineWidth: 1,
        title,
      };
    }
    if (overlay.kind === 'level') {
      return {
        color: PLAN_ENTRY_COLOR,
        lineStyle: LineStyle.Dotted,
        lineWidth: 1,
        title,
      };
    }
    return {
      color: PLAN_INVALIDATION_COLOR,
      lineStyle: LineStyle.Dotted,
      lineWidth: 1,
      title,
    };
  }
  switch (overlay.kind) {
    case 'level':
      return {
        color: PATTERN_LEVEL_COLOR,
        lineStyle: recoLevelLineStyle(title),
        lineWidth: recoLevelLineWidth(title),
        title,
      };
    case 'target':
      return {
        color: PATTERN_TARGET_COLOR,
        lineStyle: LineStyle.Dashed,
        lineWidth: 1,
        title,
      };
    case 'invalidation':
      return {
        color: PATTERN_INVALIDATION_COLOR,
        lineStyle: LineStyle.Dashed,
        lineWidth: 1,
        title,
      };
  }
}
