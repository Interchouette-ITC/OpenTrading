// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

export interface PatternScreenshotPayload {
  label: string;
  dataUrl: string;
}

/** Returns payload when raw has string label and dataUrl; otherwise null. */
export function normalizePatternScreenshot(
  raw: unknown,
): PatternScreenshotPayload | null {
  if (
    raw &&
    typeof raw === 'object' &&
    typeof (raw as PatternScreenshotPayload).label === 'string' &&
    typeof (raw as PatternScreenshotPayload).dataUrl === 'string'
  ) {
    return raw as PatternScreenshotPayload;
  }
  return null;
}
