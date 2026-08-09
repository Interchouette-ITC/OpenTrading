// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { TradingPlanPayload } from '../ai/conversation.service';
import type { DetectedPattern } from '../ai/llm-chat.service';

/** Short chart title suffix shared by chat labels (name · Bias). */
export function formatPatternChartTitleLabel(
  name: string,
  bias: string | undefined,
): string {
  const trimmed = name.trim();
  const normalized = (bias ?? 'neutral').toLowerCase();
  const biasLabel =
    normalized === 'bullish'
      ? 'Bullish'
      : normalized === 'bearish'
        ? 'Bearish'
        : 'Neutral';
  return `${trimmed} · ${biasLabel}`;
}

/** Returns a label suffix for an annotated pattern-detection screenshot. */
export function buildPatternScreenshotLabel(
  pattern: DetectedPattern | undefined,
): string {
  if (!pattern?.name) {
    return 'Plan + Pattern reco (annotated)';
  }
  return `Plan + Pattern reco (annotated) — ${formatPatternChartTitleLabel(pattern.name, pattern.bias)}`;
}

/** Returns a label suffix for an annotated trading-plan screenshot. */
export function buildTradingPlanScreenshotLabel(
  plan: TradingPlanPayload,
): string {
  const direction = plan.direction?.trim();
  if (!direction) {
    return 'Plan + Pattern reco (annotated)';
  }
  return `Plan + Pattern reco (annotated) — ${direction}`;
}

/** Returns a label suffix for a rich SVG composited pattern card. */
export function buildRichPatternScreenshotLabel(
  pattern: DetectedPattern | undefined,
): string {
  if (!pattern?.name) {
    return 'Annotated chart';
  }
  return `Annotated chart — ${formatPatternChartTitleLabel(pattern.name, pattern.bias)}`;
}
