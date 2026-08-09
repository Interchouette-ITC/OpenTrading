// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  isModelRecommendedForRole,
  type LlmModelOption,
  type LlmModelRole,
} from '../constants/llm-models.constants';

/** Formats token count. */
export function formatTokenCount(n: number): string {
  if (n >= 1_000_000) {
    const scaled = n / 1_000_000;
    return scaled >= 10 || Number.isInteger(scaled)
      ? `${Number.isInteger(scaled) ? scaled : scaled.toFixed(1)}M`
      : scaled.toFixed(1).replace(/\.0$/, '') + 'M';
  }
  if (n >= 1_000) {
    const scaled = n / 1_000;
    return scaled >= 10 || Number.isInteger(scaled)
      ? `${Number.isInteger(scaled) ? scaled : scaled.toFixed(1)}k`
      : scaled.toFixed(1).replace(/\.0$/, '') + 'k';
  }
  return n.toLocaleString('en-US');
}

/** Full token count for phase labels (no k rounding — est vs usage must be distinguishable). */
function formatPhaseTokenCount(n: number): string {
  return n.toLocaleString('en-US');
}

/** Compact token label for a pipeline step (local estimate and/or provider usage). */
export function formatPhaseTokenLabel(step: {
  inputTokens?: number;
  usageInputTokens?: number;
}): string | null {
  const est = step.inputTokens;
  const usage = step.usageInputTokens;
  const parts: string[] = [];
  if (est != null) {
    parts.push(`~${formatPhaseTokenCount(est)} est`);
  }
  if (usage != null && usage !== est) {
    parts.push(`${formatPhaseTokenCount(usage)} usage`);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

function formatTokenContext(maxIn?: number, maxOut?: number): string | null {
  if (maxIn !== undefined && maxOut !== undefined) {
    return `${formatTokenCount(maxIn)} in / ${formatTokenCount(maxOut)} out tokens`;
  }
  if (maxIn !== undefined) {
    return `${formatTokenCount(maxIn)} in tokens`;
  }
  if (maxOut !== undefined) {
    return `${formatTokenCount(maxOut)} out tokens`;
  }
  return null;
}

function formatCapabilities(option: LlmModelOption): string | null {
  const caps: string[] = [];
  if (option.capabilities?.vision) {
    caps.push('vision');
  }
  if (option.capabilities?.tools) {
    caps.push('tools');
  }
  return caps.length > 0 ? caps.join(', ') : null;
}

function stripConcurrentText(text: string): string {
  return text.replace(/\s*·\s*\d+\s+concurrent/gi, '');
}

/** One-line hint for the selected model (quota, billing, context, capabilities). */
export function formatModelSelectHint(
  role: LlmModelRole,
  option: LlmModelOption,
): string | null {
  const parts: string[] = [];
  const summary = option.quotaSummary?.trim();

  if (summary) {
    parts.push(stripConcurrentText(summary));
  } else {
    const tier = option.rateLimitTier?.trim();
    if (tier) {
      parts.push(`Tier: ${tier}`);
    }
    const tokens = formatTokenContext(
      option.maxInputTokens,
      option.maxOutputTokens,
    );
    if (tokens) {
      parts.push(tokens);
    }
  }

  if (option.billing === 'free') {
    parts.push('Free');
  } else if (option.billing === 'paid') {
    parts.push('Paid');
  }

  const capabilities = formatCapabilities(option);
  if (capabilities) {
    parts.push(capabilities);
  }

  if (isModelRecommendedForRole(option, role)) {
    parts.push('Recommended');
  }

  return parts.length > 0 ? parts.join(' · ') : null;
}
