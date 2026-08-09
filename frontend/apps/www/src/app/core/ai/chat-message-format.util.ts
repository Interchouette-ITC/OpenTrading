// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { marked } from 'marked';

export type ChatMessageSegment =
  | { kind: 'text'; content: string }
  | { kind: 'code'; content: string; language: string };

const FENCE_RE = /```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)```/g;
const LEADING_CHAT_WHITESPACE_RE = /^[\s\u00a0\u200b\r\n]+/;

/** Strips leading whitespace (incl. nbsp / zero-width) from streamed chat text. */
export function trimChatMessageLeading(text: string): string {
  return text.replace(LEADING_CHAT_WHITESPACE_RE, '');
}

marked.use({
  breaks: true,
  gfm: true,
  renderer: {
    html({ text }) {
      return escapeHtml(text);
    },
  },
});

/** Splits message text into prose and fenced code segments. */
export function splitFencedCodeBlocks(text: string): ChatMessageSegment[] {
  const segments: ChatMessageSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  FENCE_RE.lastIndex = 0;
  while ((match = FENCE_RE.exec(text)) !== null) {
    const before = text.slice(lastIndex, match.index);
    if (before.length > 0) {
      segments.push({ kind: 'text', content: before });
    }
    segments.push({
      kind: 'code',
      language: match[1] ?? 'json',
      content: match[2] ?? '',
    });
    lastIndex = match.index + match[0].length;
  }

  const tail = text.slice(lastIndex);
  if (tail.length > 0) {
    segments.push({ kind: 'text', content: tail });
  }

  if (segments.length === 0 && text.length > 0) {
    segments.push({ kind: 'text', content: text });
  }

  return segments;
}

/** Escape html. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Returns true when text contains common prose markdown markers. */
export function hasProseMarkdown(text: string): boolean {
  return (
    /^#{1,6}\s/m.test(text) ||
    /^[*-]\s/m.test(text) ||
    /\*\*[^*\n]+\*\*/.test(text)
  );
}

/** Renders prose markdown to HTML; raw HTML in input is escaped. */
export function formatProseMarkdown(text: string): string {
  const trimmed = trimChatMessageLeading(text);
  if (!trimmed) {
    return '';
  }
  return marked.parse(trimmed, { async: false }) as string;
}

/** Whether has fenced code blocks. */
export function hasFencedCodeBlocks(text: string): boolean {
  FENCE_RE.lastIndex = 0;
  return FENCE_RE.test(text);
}

function findBalancedJsonEnd(text: string, start: number): number | null {
  const opener = text[start];
  if (opener !== '{' && opener !== '[') {
    return null;
  }
  const closer = opener === '{' ? '}' : ']';
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (c === opener) {
      depth += 1;
    } else if (c === closer) {
      depth -= 1;
      if (depth === 0) {
        return i + 1;
      }
    }
  }
  return null;
}

function findNextJsonStart(text: string, from: number): number {
  for (let i = from; i < text.length; i++) {
    if (text[i] === '{' || text[i] === '[') {
      return i;
    }
  }
  return -1;
}

function prettifyJsonString(raw: string): string | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object') {
      return null;
    }
    return JSON.stringify(parsed, null, 2);
  } catch {
    return null;
  }
}

function fenceJsonBlock(pretty: string): string {
  return `\`\`\`json\n${pretty}\n\`\`\``;
}

function serializeCodeFence(language: string, content: string): string {
  const lang = language.trim() || 'json';
  return `\`\`\`${lang}\n${content}\n\`\`\``;
}

function prettifyJsonCodeContent(content: string, language: string): string {
  const lang = language.trim().toLowerCase();
  if (lang && lang !== 'json') {
    return content;
  }
  return prettifyJsonString(content.trim()) ?? content;
}

/** True when text looks like a provider/API failure rather than chat prose with inline JSON. */
export function looksLikeProviderErrorMessage(text: string): boolean {
  return (
    /\bfailed:\s*\S+\s+\d{3}\b/i.test(text) ||
    /\b\d{3}\s+Bad Request\b/i.test(text) ||
    /content_filter|content management policy|ResponsibleAIPolicyViolation/i.test(
      text,
    )
  );
}

/** Replaces inline JSON objects/arrays in plain text with fenced pretty-printed blocks. */
function extractInlineJsonInText(text: string): string {
  const parts: string[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const openIdx = findNextJsonStart(text, cursor);
    if (openIdx < 0) {
      parts.push(text.slice(cursor));
      break;
    }

    parts.push(text.slice(cursor, openIdx));
    const endIdx = findBalancedJsonEnd(text, openIdx);
    if (endIdx === null) {
      parts.push(text.slice(openIdx));
      break;
    }

    const candidate = text.slice(openIdx, endIdx);
    const pretty = prettifyJsonString(candidate);
    if (pretty === null) {
      parts.push(candidate);
      cursor = endIdx;
      continue;
    }

    parts.push(fenceJsonBlock(pretty));
    cursor = endIdx;
  }

  return parts.join('');
}

/** Finds inline JSON, pretty-prints it, and wraps it in fenced blocks for highlighting. */
export function normalizeChatMessageContent(text: string): string {
  if (looksLikeProviderErrorMessage(text)) {
    return text;
  }
  const segments = splitFencedCodeBlocks(text);
  return segments
    .map((seg) => {
      if (seg.kind === 'code') {
        const lang = seg.language ?? 'json';
        const content = prettifyJsonCodeContent(seg.content, lang);
        return serializeCodeFence(lang, content);
      }
      return extractInlineJsonInText(seg.content);
    })
    .join('');
}
