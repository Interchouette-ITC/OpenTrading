// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

export const ACCEPT_JSON_HEADERS = {
  Accept: 'application/json',
} as const;

export const JSON_HEADERS = {
  ...ACCEPT_JSON_HEADERS,
  'Content-Type': 'application/json',
} as const;

export const RETURN_HEADERS = {
  ...JSON_HEADERS,
  Prefer: 'return=representation',
} as const;
