// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

export const FEEDBACK_MAX_ATTACHMENTS = 2;
export const FEEDBACK_MAX_FILE_BYTES = 3 * 1024 * 1024;
export const FEEDBACK_ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
]);
export const FEEDBACK_COUNTDOWN_TICK_MS = 250;
