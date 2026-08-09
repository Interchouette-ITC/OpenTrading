// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Shared styled console lines for `[ot:*]` namespaces.
 * Each namespace has a distinct fluorescent tag color; every line includes a
 * local wall-clock stamp and a nav-relative ms stamp.
 */

/** Console namespaces that write `%c[ot:…]` lines. */
export type OtConsoleNamespace =
  | 'ot:timing'
  | 'ot:info-layout'
  | 'ot:ob-layout'
  | 'ot:load'
  | 'ot:sync'
  | 'ot:viewport'
  | 'ot:paint'
  | 'ot:other'
  | 'ot:boot'
  | 'ot:alert'
  | 'ot:alert:audio'
  | 'ot:pattern:turn'
  | 'ot:pattern:export'
  | 'ot:screenshot'
  | 'ot:settle';

/** Fluorescent tag colors — one unique hue per namespace. */
const NS_TAG_COLOR: Record<OtConsoleNamespace, string> = {
  'ot:timing': '#00e5ff',
  'ot:info-layout': '#39ff14',
  'ot:ob-layout': '#00bcd4',
  'ot:load': '#ffea00',
  'ot:sync': '#ff9100',
  'ot:viewport': '#b388ff',
  'ot:paint': '#ff2bd6',
  'ot:other': '#e0e0e0',
  'ot:boot': '#00ff9c',
  'ot:alert': '#ff1744',
  'ot:alert:audio': '#ff5252',
  'ot:pattern:turn': '#1de9b6',
  'ot:pattern:export': '#7c4dff',
  'ot:screenshot': '#ff80ab',
  'ot:settle': '#76ff03',
};

/** Topic / label style after the colored tag. */
export const OT_LOG_STYLE_LABEL = 'color:#e8f7ff;font-weight:600';
/** Local wall-clock stamp style. */
export const OT_LOG_STYLE_CLOCK = 'color:#80cbc4;font-weight:600';
/** Duration / nav-relative ms stamp style (fluorescent yellow). */
export const OT_LOG_STYLE_MS = 'color:#ffea00;font-weight:700';
/** Key-value body style. */
export const OT_LOG_STYLE_KV =
  'color:inherit;font-weight:normal;background:transparent';

/**
 * Returns the `%c` CSS for an `[ot:…]` tag pill.
 * Background is a darkened tint of the fluorescent foreground.
 */
export function otLogTagStyle(ns: OtConsoleNamespace): string {
  const fg = NS_TAG_COLOR[ns];
  return `color:${fg};font-weight:700;background:#0a0a0a;padding:0.1em 0.35em;border-radius:0.2em`;
}

/** Formats unknown values for inline `key=value` console text (no raw Object dumps). */
export function otFormatKvValue(value: unknown): string {
  if (value === null || value === undefined) {
    return String(value);
  }
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return String(value);
  }
  return JSON.stringify(value);
}

/** Builds a space-separated `key=value` string from a record. */
export function otFormatKv(kv?: Record<string, unknown>): string {
  if (!kv || Object.keys(kv).length === 0) {
    return '';
  }
  return Object.entries(kv)
    .map(([k, v]) => `${k}=${otFormatKvValue(v)}`)
    .join(' ');
}

/** Milliseconds since navigation start (`performance.now()`), or 0 when unavailable. */
export function otNowMs(): number {
  if (typeof performance === 'undefined') {
    return 0;
  }
  return performance.now();
}

/** Pads a non-negative integer to at least `width` digits. */
function pad2(n: number, width = 2): string {
  return String(Math.trunc(n)).padStart(width, '0');
}

/**
 * Local wall-clock stamp for console lines (`YYYY-MM-DD HH:mm:ss.SSS`).
 * Uses the machine local timezone.
 */
export function otClockStamp(date: Date = new Date()): string {
  return (
    `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ` +
    `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}.` +
    `${pad2(date.getMilliseconds(), 3)}`
  );
}

export type OtConsoleWriteOptions = {
  ns: OtConsoleNamespace;
  /** Short topic / label after the tag (e.g. `limits`, `SUMMARY`). */
  topic: string;
  /**
   * Nav-relative or duration stamp in ms. Defaults to `performance.now()`
   * (time since navigation) when omitted.
   */
  ms?: number;
  /** Flat key=value payload (no nested Object dumps). */
  kv?: Record<string, unknown>;
  level?: 'log' | 'warn' | 'info';
};

/**
 * Writes one styled `[ot:ns] topic YYYY-MM-DD HH:mm:ss.SSS N.Nms key=value…` line.
 * Always includes local wall-clock + nav-relative ms; never appends a raw Object.
 */
export function otConsoleWrite(options: OtConsoleWriteOptions): void {
  const { ns, topic, kv, level = 'log' } = options;
  const ms = options.ms ?? otNowMs();
  const clock = otClockStamp();
  const kvStr = otFormatKv(kv);
  const suffix = kvStr.length > 0 ? ` ${kvStr}` : '';
  console[level](
    `%c[${ns}]%c ${topic} %c${clock}%c %c${ms.toFixed(1)}ms%c${suffix}`,
    otLogTagStyle(ns),
    OT_LOG_STYLE_LABEL,
    OT_LOG_STYLE_CLOCK,
    OT_LOG_STYLE_KV,
    OT_LOG_STYLE_MS,
    OT_LOG_STYLE_KV,
  );
}
