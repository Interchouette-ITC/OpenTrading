// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { ChartProbeEventGroup } from '../chart/probes/event-groups';
import {
  disableOtNamespaces,
  enableOtNamespaces,
  isOtNamespaceEnabled,
  type OtDebugNamespace,
} from './ot-debug';
import { otConsoleWrite, type OtConsoleNamespace } from './ot-console';

const CHART_VERBOSE_NAMESPACES: OtDebugNamespace[] = [
  'ot:load',
  'ot:sync',
  'ot:viewport',
  'ot:paint',
  'ot:other',
];

const GROUP_TO_NS: Record<ChartProbeEventGroup, OtConsoleNamespace> = {
  load: 'ot:load',
  sync: 'ot:sync',
  viewport: 'ot:viewport',
  paint: 'ot:paint',
  other: 'ot:other',
};

/** True when any chart verbose namespace is enabled. */
export function isOtVerboseEnabled(): boolean {
  return CHART_VERBOSE_NAMESPACES.some((ns) => isOtNamespaceEnabled(ns));
}

/** Enables colored chart console namespaces. */
export function enableOtVerbose(): void {
  enableOtNamespaces(...CHART_VERBOSE_NAMESPACES);
}

/** Disables chart console namespaces. */
export function disableOtVerbose(): void {
  disableOtNamespaces(...CHART_VERBOSE_NAMESPACES);
}

/**
 * Logs one line under the matching `ot:<group>` namespace.
 * Extra args are inlined as `key=value` (objects flattened); never dumped as Object.
 */
export function otLog(
  group: ChartProbeEventGroup,
  message: string,
  ...args: unknown[]
): void {
  const ns = GROUP_TO_NS[group];
  if (!isOtNamespaceEnabled(ns as OtDebugNamespace)) {
    return;
  }
  const kv: Record<string, unknown> = {};
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg !== null && typeof arg === 'object' && !Array.isArray(arg)) {
      Object.assign(kv, arg as Record<string, unknown>);
    } else if (typeof arg === 'string' && arg.length > 0) {
      kv[`detail${i === 0 ? '' : i}`] = arg;
    } else if (arg !== undefined) {
      kv[`arg${i}`] = arg;
    }
  }
  otConsoleWrite({
    ns,
    topic: message,
    kv: Object.keys(kv).length > 0 ? kv : undefined,
  });
}
