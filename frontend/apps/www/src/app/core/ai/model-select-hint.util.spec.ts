// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  formatModelSelectHint,
  formatPhaseTokenLabel,
  formatTokenCount,
} from './model-select-hint.util';
import type { LlmModelOption } from '../constants/llm-models.constants';

describe('formatTokenCount', () => {
  it('formats thousands with one decimal when not exact', () => {
    expect(formatTokenCount(10380)).toBe('10.4k');
    expect(formatTokenCount(1000)).toBe('1k');
    expect(formatTokenCount(1200)).toBe('1.2k');
  });

  it('formats small counts with grouping', () => {
    expect(formatTokenCount(842)).toBe('842');
  });
});

describe('formatPhaseTokenLabel', () => {
  it('shows estimate and usage when they differ', () => {
    expect(
      formatPhaseTokenLabel({ inputTokens: 10380, usageInputTokens: 9842 }),
    ).toBe('~10,380 est · 9,842 usage');
  });

  it('shows estimate only when usage matches estimate', () => {
    expect(
      formatPhaseTokenLabel({ inputTokens: 10381, usageInputTokens: 10381 }),
    ).toBe('~10,381 est');
  });

  it('shows estimate only when usage is missing', () => {
    expect(formatPhaseTokenLabel({ inputTokens: 10380 })).toBe('~10,380 est');
  });

  it('shows usage only when estimate is missing', () => {
    expect(formatPhaseTokenLabel({ usageInputTokens: 6016 })).toBe(
      '6,016 usage',
    );
  });
});

describe('formatModelSelectHint', () => {
  it('uses quota summary and appends billing and recommended', () => {
    const option: LlmModelOption = {
      id: 'openai/gpt-4o',
      label: 'GPT-4o',
      billing: 'free',
      quotaSummary: 'Tier: high · 10 req/min · 50 req/day',
      recommended: { chat: true },
    };
    const hint = formatModelSelectHint('chat', option);
    expect(hint).toContain('Tier: high');
    expect(hint).toContain('Free');
    expect(hint).toContain('Recommended');
  });

  it('falls back to tier and token context when no summary', () => {
    const option: LlmModelOption = {
      id: 'local',
      label: 'Local',
      rateLimitTier: 'low',
      maxInputTokens: 8_000,
      maxOutputTokens: 4_000,
      capabilities: { vision: true, tools: true },
    };
    const hint = formatModelSelectHint('vision', option);
    expect(hint).toContain('Tier: low');
    expect(hint).toContain('8k in / 4k out tokens');
    expect(hint).toContain('vision, tools');
  });

  it('strips concurrent text from cached quota summaries', () => {
    const option: LlmModelOption = {
      id: 'openai/gpt-4o',
      label: 'GPT-4o',
      quotaSummary:
        'Tier: high · 10 req/min · 50 req/day · 8k in / 4k out · 5 concurrent (Copilot Free; Limits vary by Copilot plan)',
    };
    const hint = formatModelSelectHint('chat', option);
    expect(hint).not.toContain('concurrent');
    expect(hint).toContain('10 req/min');
  });

  it('returns null when no metadata', () => {
    expect(formatModelSelectHint('chat', { id: 'x', label: 'X' })).toBeNull();
  });
});
