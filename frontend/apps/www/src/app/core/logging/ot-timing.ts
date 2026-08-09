// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  enableOtNamespaces,
  disableOtNamespaces,
  isOtNamespaceEnabled,
  type OtDebugNamespace,
} from './ot-debug';
import { otConsoleWrite } from './ot-console';

const TIMING_NS: OtDebugNamespace = 'ot:timing';

interface TimingMark {
  t0: number;
  label: string;
}

const marks = new Map<string, TimingMark>();
const sectionTotals = new Map<string, { ms: number; count: number }>();
let loadEpoch = 0;
let loadEpochStartedAt = 0;
let forceEnabled = false;

/** True when timing logs should print. */
export function isOtTimingEnabled(): boolean {
  return forceEnabled || isOtNamespaceEnabled(TIMING_NS) === true;
}

/** Enable cyan/yellow `ot:timing` console lines. */
export function enableOtTiming(): void {
  forceEnabled = true;
  enableOtNamespaces(TIMING_NS);
}

/** Disable timing console lines. */
export function disableOtTiming(): void {
  forceEnabled = false;
  disableOtNamespaces(TIMING_NS);
}

/** Starts a new load timing epoch (clears in-flight marks + section totals). */
export function otTimingBeginLoad(loadId: string): void {
  loadEpoch += 1;
  loadEpochStartedAt = performance.now();
  marks.clear();
  sectionTotals.clear();
  otTimingMark('load', 'load');
  if (isOtTimingEnabled()) {
    writeTimingLine(`load begin ${loadId}`, 0, { epoch: loadEpoch });
  }
}

/** Records a named mark (overwrites same id). */
export function otTimingMark(id: string, label = id): void {
  marks.set(id, { t0: performance.now(), label });
}

/**
 * Ends a mark and logs duration. Returns ms, or null if mark missing / disabled.
 * Accumulates into section totals keyed by `section` (defaults to mark label).
 */
export function otTimingEnd(
  id: string,
  section?: string,
  extra?: Record<string, unknown>,
): number | null {
  const mark = marks.get(id);
  if (!mark) {
    return null;
  }
  marks.delete(id);
  const ms = performance.now() - mark.t0;
  const sectionKey = section ?? mark.label;
  const prev = sectionTotals.get(sectionKey) ?? { ms: 0, count: 0 };
  sectionTotals.set(sectionKey, {
    ms: prev.ms + ms,
    count: prev.count + 1,
  });
  if (isOtTimingEnabled()) {
    const sinceLoad =
      loadEpochStartedAt > 0
        ? performance.now() - loadEpochStartedAt
        : undefined;
    writeTimingLine(mark.label, ms, {
      ...extra,
      section: sectionKey,
      ...(sinceLoad != null ? { sinceLoadMs: Math.round(sinceLoad) } : {}),
    });
  }
  return ms;
}

/** Logs a one-shot span without a prior mark. */
export function otTimingSpan(
  label: string,
  ms: number,
  extra?: Record<string, unknown>,
): void {
  const sectionKey =
    typeof extra?.['section'] === 'string' ? extra['section'] : label;
  const prev = sectionTotals.get(sectionKey) ?? { ms: 0, count: 0 };
  sectionTotals.set(sectionKey, {
    ms: prev.ms + ms,
    count: prev.count + 1,
  });
  if (isOtTimingEnabled()) {
    writeTimingLine(label, ms, extra);
  }
}

/** Instant log (no duration). */
export function otTimingNote(
  label: string,
  extra?: Record<string, unknown>,
): void {
  if (!isOtTimingEnabled()) {
    return;
  }
  const sinceLoad =
    loadEpochStartedAt > 0
      ? Math.round(performance.now() - loadEpochStartedAt)
      : undefined;
  writeTimingLine(label, sinceLoad ?? 0, {
    ...extra,
    instant: true,
    ...(sinceLoad != null ? { sinceLoadMs: sinceLoad } : {}),
  });
}

/** Prints aggregated section totals for the current load epoch. */
export function otTimingSummary(loadId?: string): void {
  if (!isOtTimingEnabled()) {
    return;
  }
  const totalMs =
    loadEpochStartedAt > 0 ? performance.now() - loadEpochStartedAt : 0;
  const rows = [...sectionTotals.entries()]
    .map(([section, { ms, count }]) => ({
      section,
      ms: Math.round(ms * 10) / 10,
      count,
      pct: totalMs > 0 ? Math.round((ms / totalMs) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.ms - a.ms);

  otConsoleWrite({
    ns: 'ot:timing',
    topic: 'SUMMARY',
    ms: totalMs,
    kv: { loadId: loadId ?? '' },
  });
  console.table(rows);
}

function writeTimingLine(
  label: string,
  ms: number,
  extra?: Record<string, unknown>,
): void {
  otConsoleWrite({
    ns: 'ot:timing',
    topic: label,
    ms,
    kv: extra,
  });
}
