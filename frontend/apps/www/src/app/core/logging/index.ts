// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

export {
  enableOtNamespaces,
  disableOtNamespaces,
  isOtNamespaceEnabled,
  otDebug,
  otDebugLib,
} from './ot-debug';
export type { OtDebugNamespace } from './ot-debug';
export {
  enableOtVerbose,
  disableOtVerbose,
  isOtVerboseEnabled,
  otLog,
} from './ot-chart-log';
export {
  enableOtTiming,
  disableOtTiming,
  isOtTimingEnabled,
  otTimingBeginLoad,
  otTimingMark,
  otTimingEnd,
  otTimingSpan,
  otTimingNote,
  otTimingSummary,
} from './ot-timing';
export {
  otConsoleWrite,
  otLogTagStyle,
  otFormatKv,
  otFormatKvValue,
  otNowMs,
  otClockStamp,
  OT_LOG_STYLE_LABEL,
  OT_LOG_STYLE_CLOCK,
  OT_LOG_STYLE_MS,
  OT_LOG_STYLE_KV,
} from './ot-console';
export type { OtConsoleNamespace, OtConsoleWriteOptions } from './ot-console';
