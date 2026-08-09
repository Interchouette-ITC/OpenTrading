// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** Milliseconds for one API interval string (e.g. 1m, 4h, 1d). */
export function apiIntervalDurationMs(interval: string): number | null {
  const normalized = interval.trim().toLowerCase();
  const match = /^(\d+)([mhdw])$/.exec(normalized);
  if (!match) {
    if (normalized === '1w') return 7 * 86_400_000;
    if (interval === '1M') return 30 * 86_400_000;
    if (interval === '3M') return 90 * 86_400_000;
    return null;
  }
  const amount = Number(match[1]);
  const unit = match[2];
  if (!Number.isFinite(amount) || amount <= 0) return null;
  switch (unit) {
    case 'm':
      return amount * 60_000;
    case 'h':
      return amount * 3_600_000;
    case 'd':
      return amount * 86_400_000;
    case 'w':
      return amount * 7 * 86_400_000;
    default:
      return null;
  }
}

/** Formats exchange bar open_time for history UI. */
export function formatBarOpenTime(openTimeMs: number, locale?: string): string {
  try {
    return new Date(openTimeMs).toLocaleTimeString(locale, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '—';
  }
}

/** Ms from bar close boundary to firedAt (positive = after close). */
export function firingLatencyAfterBarCloseMs(
  firedAtIso: string,
  closedBarOpenTime: number,
  interval: string,
): number | null {
  const durationMs = apiIntervalDurationMs(interval);
  const firedAtMs = Date.parse(firedAtIso);
  if (durationMs == null || !Number.isFinite(firedAtMs)) {
    return null;
  }
  return firedAtMs - (closedBarOpenTime + durationMs);
}

/** Human label e.g. "fired +0.8s" or "fired −2.1s". */
export function formatFireLatencyLabel(
  latencyMs: number | null,
): string | null {
  if (latencyMs == null || !Number.isFinite(latencyMs)) {
    return null;
  }
  const absSec = Math.abs(latencyMs) / 1000;
  const formatted =
    absSec < 10 ? absSec.toFixed(1) : String(Math.round(absSec));
  const sign = latencyMs >= 0 ? '+' : '−';
  return `fired ${sign}${formatted}s`;
}

/** Combined history meta: "Bar 01:44:00 · fired +0.8s". */
export function formatBarFireMeta(
  closedBarOpenTime: number | undefined,
  firedAtIso: string,
  interval: string | undefined,
): string | null {
  if (closedBarOpenTime == null) {
    return null;
  }
  const barLabel = `Bar ${formatBarOpenTime(closedBarOpenTime)}`;
  if (!interval) {
    return barLabel;
  }
  const latency = firingLatencyAfterBarCloseMs(
    firedAtIso,
    closedBarOpenTime,
    interval,
  );
  const latencyLabel = formatFireLatencyLabel(latency);
  return latencyLabel ? `${barLabel} · ${latencyLabel}` : barLabel;
}
