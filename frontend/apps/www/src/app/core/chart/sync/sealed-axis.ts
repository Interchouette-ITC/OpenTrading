// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

export interface SealedAxisTick {
  /** UTC midnight of the tick day. */
  dayStartSec: number;
  /** Native LWC-style label (month short or day number). */
  label: string;
}

/** UTC day start (midnight) for a timestamp in seconds. */
export function utcDayStartSec(timeSec: number): number {
  return Math.floor(timeSec / 86400) * 86400;
}

/**
 * Native-style axis ticks for a sealed UTC window (same text Candles/LWC use).
 * Intraday (<36h): HH:MM UTC. Multi-day: month short / day numbers (2-day step ≥10d).
 */
export function buildSealedNativeAxisTicks(
  fromSec: number,
  toSec: number,
  locale: string,
): SealedAxisTick[] {
  if (
    !Number.isFinite(fromSec) ||
    !Number.isFinite(toSec) ||
    toSec <= fromSec
  ) {
    return [];
  }
  const spanSec = toSec - fromSec;
  if (spanSec < 36 * 3600) {
    const tickCount = Math.min(8, Math.max(2, Math.ceil(spanSec / 1800)));
    const step = spanSec / (tickCount - 1);
    const ticks: SealedAxisTick[] = [];
    for (let i = 0; i < tickCount; i++) {
      const t = fromSec + i * step;
      const date = new Date(t * 1000);
      ticks.push({
        dayStartSec: Math.floor(t),
        label: date.toLocaleTimeString(locale, {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
          timeZone: 'UTC',
        }),
      });
    }
    return ticks;
  }
  const fromDay = utcDayStartSec(fromSec);
  const toDay = utcDayStartSec(toSec);
  const spanDays = Math.max(1, Math.round((toDay - fromDay) / 86400));
  const stepDays = spanDays >= 10 ? 2 : 1;
  const ticks: SealedAxisTick[] = [];
  let emittedMonthKey: string | null = null;

  for (let t = fromDay; t <= toDay; t += stepDays * 86400) {
    const date = new Date(t * 1000);
    const monthKey = `${date.getUTCFullYear()}-${date.getUTCMonth()}`;
    const isMonthBoundary = date.getUTCDate() === 1;
    const needsMonthLabel =
      emittedMonthKey !== monthKey && (isMonthBoundary || ticks.length === 0);

    if (needsMonthLabel) {
      ticks.push({
        dayStartSec: t,
        label: date.toLocaleDateString(locale, {
          month: 'short',
          timeZone: 'UTC',
        }),
      });
      emittedMonthKey = monthKey;
      continue;
    }

    ticks.push({
      dayStartSec: t,
      label: date.toLocaleDateString(locale, {
        day: 'numeric',
        timeZone: 'UTC',
      }),
    });
  }
  return ticks;
}
