// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  isModelRecommendedForRole,
  modelOptionToneClass,
} from './llm-models.constants';

describe('llm-models.constants recommendations', () => {
  it('reads recommended flags from API model shape', () => {
    const option = {
      id: 'openai/gpt-4.1-mini',
      label: 'GPT-4.1 mini',
      recommended: { finance: true, chat: false, vision: true },
    };
    expect(isModelRecommendedForRole(option, 'finance')).toBe(true);
    expect(isModelRecommendedForRole(option, 'chat')).toBe(false);
    expect(isModelRecommendedForRole(option, 'vision')).toBe(true);
  });

  it('returns false when recommended is absent', () => {
    expect(isModelRecommendedForRole({ id: 'a', label: 'A' }, 'chat')).toBe(
      false,
    );
  });
});

describe('llm-models.constants billing tone', () => {
  it('prefers recommended over billing', () => {
    expect(
      modelOptionToneClass(
        {
          id: 'meta-llama/llama-3.3-70b-instruct:free',
          label: 'Llama 3.3',
          billing: 'free',
          recommended: { chat: true },
        },
        'chat',
      ),
    ).toBe('ai-chat-panel__model-option--recommended');
  });

  it('maps free and paid billing to tone classes', () => {
    expect(
      modelOptionToneClass(
        { id: 'x:free', label: 'X', billing: 'free' },
        'chat',
      ),
    ).toBe('ai-chat-panel__model-option--free');
    expect(
      modelOptionToneClass(
        { id: 'anthropic/claude-sonnet-4', label: 'Claude', billing: 'paid' },
        'chat',
      ),
    ).toBe('ai-chat-panel__model-option--paid');
  });
});
