// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

export interface HighlightCodeBlock {
  language: string;
  code: string;
}

export interface HighlightRequest {
  blocks: HighlightCodeBlock[];
}

export interface HighlightResponse {
  html: string[];
}
