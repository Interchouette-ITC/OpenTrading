// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

export const environment = {
  production: false,
  hostedDemo: false,
  /** When true, watchlist prices use REST only (no WebSocket). */
  forceRestMode: false,
  /** When true, collect chart dump events (console quiet unless __ot.verbose()). */
  chartLoadDebug: true,
  /** When true, enable ot:pattern:turn debug logs. */
  patternTurnDebug: false,
  /** When true, enable ot:pattern:export debug logs. */
  patternRichExportDebug: false,
  /** When true, enable ot:boot startup phase timings. */
  bootDebug: false,
  /** When true, enable ot:alert / ot:alert:audio eval traces. */
  alertDebug: false,
};
