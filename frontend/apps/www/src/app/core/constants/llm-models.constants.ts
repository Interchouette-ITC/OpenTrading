// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

export interface ModelCapabilities {
  chat?: boolean;
  vision?: boolean;
  tools?: boolean;
}

export interface ModelRecommendation {
  finance?: boolean;
  chat?: boolean;
  vision?: boolean;
}

export type LlmModelRole = 'finance' | 'chat' | 'vision';

export type ModelBilling = 'free' | 'paid';

export interface LlmModelOption {
  id: string;
  label: string;
  capabilities?: ModelCapabilities;
  recommended?: ModelRecommendation;
  billing?: ModelBilling;
  maxInputTokens?: number;
  maxOutputTokens?: number;
  rateLimitTier?: string;
  quotaSummary?: string;
}

/** True when the model option is marked recommended for the role. */
export function isModelRecommendedForRole(
  option: LlmModelOption,
  role: LlmModelRole,
): boolean {
  return option.recommended?.[role] === true;
}

/** Returns a CSS class token for recommended, free, or paid billing tone. */
export function modelOptionToneClass(
  option: LlmModelOption,
  role: LlmModelRole,
): string | null {
  if (isModelRecommendedForRole(option, role)) {
    return 'ai-chat-panel__model-option--recommended';
  }
  if (option.billing === 'free') {
    return 'ai-chat-panel__model-option--free';
  }
  if (option.billing === 'paid') {
    return 'ai-chat-panel__model-option--paid';
  }
  return null;
}

/** True when the model supports vision via capabilities or id heuristics. */
export function isVisionModel(option: LlmModelOption): boolean {
  if (option.capabilities?.vision === true) {
    return true;
  }
  const id = option.id.toLowerCase();
  return (
    id.includes('llava') ||
    id.includes('vision') ||
    id.includes('vl') ||
    id.includes('-vl') ||
    id.includes('pixtral')
  );
}
