// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import debug from 'debug';
import type { Debugger } from 'debug';
import {
  otConsoleWrite,
  otFormatKvValue,
  type OtConsoleNamespace,
} from './ot-console';

/** Valid `debug` package namespace strings for `otDebug`. */
export type OtDebugNamespace =
  | 'ot:load'
  | 'ot:sync'
  | 'ot:viewport'
  | 'ot:paint'
  | 'ot:other'
  | 'ot:timing'
  | 'ot:boot'
  | 'ot:alert'
  | 'ot:alert:audio'
  | 'ot:pattern:turn'
  | 'ot:pattern:export'
  | 'ot:screenshot';

const loggers = new Map<string, Debugger>();

function logger(ns: OtDebugNamespace): Debugger {
  let log = loggers.get(ns);
  if (!log) {
    log = debug(ns);
    loggers.set(ns, log);
  }
  return log;
}

/** Enable one or more namespaces without clearing unrelated debug enables. */
export function enableOtNamespaces(...namespaces: OtDebugNamespace[]): void {
  if (namespaces.length === 0) {
    return;
  }
  const current = debug.disable();
  const parts = new Set(
    current
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part.length > 0),
  );
  for (const ns of namespaces) {
    parts.add(ns);
  }
  debug.enable([...parts].join(','));
}

/** Disable listed namespaces; clears debug entirely if nothing remains. */
export function disableOtNamespaces(...namespaces: OtDebugNamespace[]): void {
  if (namespaces.length === 0) {
    return;
  }
  const remove = new Set<string>(namespaces);
  const current = debug.disable();
  const parts = current
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !remove.has(part));
  if (parts.length === 0) {
    return;
  }
  debug.enable(parts.join(','));
}

/** True when the given namespace is currently enabled. */
export function isOtNamespaceEnabled(ns: OtDebugNamespace): boolean {
  return logger(ns).enabled === true;
}

/**
 * Log under an `ot:*` namespace (no-op unless that namespace is enabled).
 * Writes a fluorescent `[ot:…] topic N.Nms …` line — never a raw Object dump.
 */
export function otDebug(
  ns: OtDebugNamespace,
  message: string,
  ...args: unknown[]
): void {
  if (!isOtNamespaceEnabled(ns)) {
    return;
  }
  const kv: Record<string, unknown> = {};
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg !== null && typeof arg === 'object' && !Array.isArray(arg)) {
      Object.assign(kv, arg as Record<string, unknown>);
    } else if (arg !== undefined) {
      kv[`arg${i}`] = otFormatKvValue(arg);
    }
  }
  otConsoleWrite({
    ns: ns as OtConsoleNamespace,
    topic: message,
    kv: Object.keys(kv).length > 0 ? kv : undefined,
  });
}

export { debug as otDebugLib };
