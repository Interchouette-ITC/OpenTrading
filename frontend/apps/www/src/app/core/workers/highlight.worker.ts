// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/// <reference lib="webworker" />

/**
 * Highlight worker: syntax-highlights fenced code blocks off the main thread.
 * Uses promise-worker protocol: one message in, one value out.
 */

import registerPromiseWorker from 'promise-worker/register';
import hljs from 'highlight.js/lib/core';
import json from 'highlight.js/lib/languages/json';
import javascript from 'highlight.js/lib/languages/javascript';
import type {
  HighlightRequest,
  HighlightResponse,
} from './highlight-worker.types';

hljs.registerLanguage('json', json);
hljs.registerLanguage('javascript', javascript);

function highlightBlock(language: string, code: string): string {
  const lang = language.trim().toLowerCase() || 'json';
  try {
    if (hljs.getLanguage(lang)) {
      return hljs.highlight(code, { language: lang }).value;
    }
  } catch {
    // fall through to highlightAuto
  }
  return hljs.highlightAuto(code, ['json', 'javascript']).value;
}

registerPromiseWorker((message: HighlightRequest): HighlightResponse => {
  const html = (message?.blocks ?? []).map(({ language, code }) =>
    highlightBlock(language, code),
  );
  return { html };
});
