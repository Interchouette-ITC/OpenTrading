// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { LlmStreamStatus } from './llm-chat.service';
import {
  formatLlmProviderLabel,
  isLlmProviderId,
} from '../constants/llm-providers.constants';

export type LlmTraceStep = {
  phase: string;
  model: string;
  provider?: string;
};

export type AiChatStreamFlowStep = LlmTraceStep & {
  state: 'thinking' | 'answered';
  inputTokens?: number;
  usageInputTokens?: number;
};

export type AiChatStreamBlock = LlmTraceStep & {
  content: string;
};

/** Resolves provider for stream phase. */
export function resolveProviderForStreamPhase(
  phase: string | undefined,
  providers: { chat: string; finance: string; vision: string },
): string | undefined {
  const normalized = normalizeStreamBlockPhase(phase) ?? phase;
  switch (normalized) {
    case 'finance':
      return providers.finance;
    case 'vision':
    case 'pattern_vision':
      return providers.vision;
    case 'chat':
    case 'chat_loading':
    case 'illustration':
      return providers.chat;
    default:
      return providers.chat;
  }
}

/** Normalize stream block phase. */
export function normalizeStreamBlockPhase(
  phase: string | undefined,
): string | undefined {
  if (!phase || phase === 'chat_loading') {
    return phase === 'chat_loading' ? 'chat' : undefined;
  }
  return phase;
}

/** Provider display label. */
export function providerDisplayLabel(
  provider: string | undefined,
): string | null {
  const trimmed = provider?.trim() ?? '';
  if (!trimmed) {
    return null;
  }
  if (isLlmProviderId(trimmed)) {
    return formatLlmProviderLabel(trimmed);
  }
  return trimmed;
}

/** Formats phase model label. */
export function formatPhaseModelLabel(
  phase: string,
  model: string,
  humanizePhase: (phase: string) => string,
  provider?: string,
): string {
  const phaseLabel = humanizePhase(phase);
  const providerLabel = providerDisplayLabel(provider);
  if (!providerLabel) {
    return `${phaseLabel} · ${model}`;
  }
  return `${phaseLabel} · ${providerLabel} · ${model}`;
}

/** Resolves active flow step. */
export function resolveActiveFlowStep<
  T extends { phase: string; model: string; state: 'thinking' | 'answered' },
>(flow: T[], current: LlmStreamStatus | null): T | undefined {
  if (current) {
    const normalizedPhase = normalizeStreamBlockPhase(current.phase);
    const match = flow.find(
      (t) =>
        (t.phase === current.phase ||
          (normalizedPhase != null && t.phase === normalizedPhase)) &&
        t.model === current.model,
    );
    if (match) {
      return match;
    }
  }
  for (let i = flow.length - 1; i >= 0; i--) {
    if (flow[i].state === 'thinking') {
      return flow[i];
    }
  }
  return undefined;
}

function formatSectionHeaderInner(
  provider: string | undefined,
  model: string,
): string {
  const providerLabel = providerDisplayLabel(provider);
  if (!providerLabel) {
    return model;
  }
  return `${providerLabel} · ${model}`;
}

/** Serialize streaming blocks. */
export function serializeStreamingBlocks(
  blocks: AiChatStreamBlock[],
  humanizePhase: (phase: string) => string,
): string {
  return blocks
    .map((b) => {
      const inner = formatSectionHeaderInner(b.provider, b.model);
      return `${humanizePhase(b.phase)} (${inner})\n${b.content.trim()}`.trim();
    })
    .join('\n\n');
}

/** Appends a phase section (same header shape as success) with the raw error as body. */
export function appendPhaseErrorSection(
  partial: string,
  phaseStep: { phase: string; provider?: string; model: string },
  errorMessage: string,
  humanizePhase: (phase: string) => string,
): string {
  const inner = formatSectionHeaderInner(phaseStep.provider, phaseStep.model);
  const section = `${humanizePhase(phaseStep.phase)} (${inner})\n${errorMessage.trim()}`;
  const trimmedPartial = partial.trim();
  return trimmedPartial.length > 0 ? `${trimmedPartial}\n\n${section}` : section;
}

/** Builds assistant content when the stream errors after one or more phases completed. */
export function buildPartialStreamFailureContent(
  streamBlocks: AiChatStreamBlock[],
  statusFlow: readonly AiChatStreamFlowStep[],
  failureMessage: string,
  humanizePhase: (phase: string) => string,
): string {
  const partial = serializeStreamingBlocks(streamBlocks, humanizePhase).trim();
  const failedStep =
    [...statusFlow].reverse().find((s) => s.state === 'thinking') ??
    (statusFlow.length > 0 ? statusFlow[statusFlow.length - 1] : undefined);
  if (failedStep) {
    return appendPhaseErrorSection(
      partial,
      failedStep,
      failureMessage,
      humanizePhase,
    );
  }
  return partial.length > 0 ? partial : `Error: ${failureMessage}`;
}

/** Mark flow steps answered. */
export function markFlowStepsAnswered(
  flow: AiChatStreamFlowStep[],
): AiChatStreamFlowStep[] {
  return flow.map((step) =>
    step.state === 'thinking' ? { ...step, state: 'answered' } : step,
  );
}

/** Formats empty stream message. */
export function formatEmptyStreamMessage(
  trace: readonly LlmTraceStep[],
  fallback: { provider: string; model: string },
): string {
  const last = trace[trace.length - 1];
  const provider = last?.provider?.trim() || fallback.provider;
  const model = last?.model?.trim() || fallback.model;
  if (provider === 'ollama') {
    return 'No response from model. Check that Ollama is running and the model is loaded.';
  }
  const providerLabel = providerDisplayLabel(provider) ?? provider;
  return `No response from ${providerLabel} model ${model}. Check API key in LLM Settings and that the model is available.`;
}

/** Maps stream error message. */
export function mapStreamErrorMessage(err: unknown): string {
  const raw =
    err instanceof Error
      ? err.message
      : 'Could not reach the AI. Check that the backend and your chosen provider are configured.';
  if (/401|invalid.*api.*key|authentication/i.test(raw)) {
    return 'Invalid API key. Check LLM Settings.';
  }
  if (/not configured|API key not configured/i.test(raw)) {
    return 'Provider not configured. Add an API key in LLM Settings.';
  }
  return raw;
}

/** Humanize chat stream phase. */
export function humanizeChatStreamPhase(phase: string): string {
  if (!phase) return 'Unknown';
  if (phase === 'pattern_vision') return 'Pattern vision';
  if (phase === 'illustration') return 'AI illustration';
  if (phase === 'vision') return 'Vision summary';
  if (phase === 'finance') return 'Finance analysis';
  if (phase === 'chat') return 'Chat synthesis';
  if (phase === 'chat_loading') return 'Loading model';
  return phase
    .split('_')
    .map((part) =>
      part.length > 0 ? part.charAt(0).toUpperCase() + part.slice(1) : part,
    )
    .join(' ');
}

const SECTION_HEADER_LINE = /^(.+?) \((.+)\)$/;

function parseSectionHeaderInner(inner: string): {
  provider?: string;
  model: string;
} {
  const dotSep = inner.indexOf(' · ');
  if (dotSep >= 0) {
    const providerPart = inner.slice(0, dotSep).trim();
    const model = inner.slice(dotSep + 3).trim();
    if (model) {
      return { provider: providerPart || undefined, model };
    }
  }
  return { model: inner.trim() };
}

/** Parses chat message section title. */
export function parseChatMessageSectionTitle(line: string): {
  phase: string;
  model: string;
  provider?: string;
} | null {
  const normalized = line.replace(/\r$/, '').trim();
  const match = normalized.match(SECTION_HEADER_LINE);
  if (!match) {
    return null;
  }
  const phase = match[1].trim();
  const parsed = parseSectionHeaderInner(match[2]);
  if (!phase || !parsed.model) {
    return null;
  }
  return { phase, model: parsed.model, provider: parsed.provider };
}

/** Parses chat message content sections. */
export function parseChatMessageContentSections(
  content: string,
  formatSectionBody: (body: string) => string,
): Array<{ title: string; body: string }> | null {
  const normalized = content.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return null;
  }

  const lines = normalized.split('\n');
  const headerIndices: number[] = [];

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!SECTION_HEADER_LINE.test(trimmed)) {
      continue;
    }
    if (i === 0 || lines[i - 1].trim() === '') {
      headerIndices.push(i);
    }
  }

  if (headerIndices.length === 0) {
    return null;
  }

  const sections: Array<{ title: string; body: string }> = [];

  if (headerIndices[0] > 0) {
    const preambleLines = lines.slice(0, headerIndices[0]);
    while (preambleLines.length > 0 && preambleLines[0].trim() === '') {
      preambleLines.shift();
    }
    while (
      preambleLines.length > 0 &&
      preambleLines[preambleLines.length - 1].trim() === ''
    ) {
      preambleLines.pop();
    }
    const preambleBody = formatSectionBody(preambleLines.join('\n'));
    if (preambleBody.trim()) {
      const firstLine = preambleLines[0]?.trim() ?? '';
      const parsedPreamble = parseChatMessageSectionTitle(firstLine);
      if (parsedPreamble && preambleLines.length > 1) {
        sections.push({
          title: firstLine,
          body: formatSectionBody(preambleLines.slice(1).join('\n')),
        });
      } else {
        sections.push({ title: '', body: preambleBody });
      }
    }
  }

  for (let h = 0; h < headerIndices.length; h++) {
    const start = headerIndices[h];
    const end =
      h + 1 < headerIndices.length ? headerIndices[h + 1] : lines.length;
    const title = lines[start].trim();
    const bodyLines = lines.slice(start + 1, end);
    while (bodyLines.length > 0 && bodyLines[0].trim() === '') {
      bodyLines.shift();
    }
    while (
      bodyLines.length > 0 &&
      bodyLines[bodyLines.length - 1].trim() === ''
    ) {
      bodyLines.pop();
    }
    sections.push({
      title,
      body: formatSectionBody(bodyLines.join('\n')),
    });
  }

  return sections;
}
