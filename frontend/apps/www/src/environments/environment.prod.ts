// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

export const environment = {
  production: true,
  hostedDemo: true,
  /** When true, watchlist prices use REST only (no WebSocket). */
  forceRestMode: false,
  /** Prod default quiet; enable via localStorage open-trading.chart-load-debug=1. */
  chartLoadDebug: false,
  patternTurnDebug: false,
  patternRichExportDebug: false,
  /** When true, enable ot:boot. */
  bootDebug: false,
  /** When true, enable ot:alert / ot:alert:audio. */
  alertDebug: false,
};
