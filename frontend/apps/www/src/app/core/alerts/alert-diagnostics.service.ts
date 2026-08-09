// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import {
  alertDiagnostics,
  type AlertDiagnosticsDump,
  type AlertDiagnosticsLiveStatus,
  type AlertEvalTrace,
} from './alert-diagnostics';

/** Angular wrapper around alert eval debug logging (`environment.alertDebug`). */
@Injectable({ providedIn: 'root' })
export class AlertDiagnosticsService {
  private readonly destroyRef = inject(DestroyRef);

  private readonly liveStatusSignal = signal<AlertDiagnosticsLiveStatus>(
    alertDiagnostics.getLiveStatus(),
  );

  readonly liveStatus = this.liveStatusSignal.asReadonly();

  /** Subscribes live status to the signal and unsubscribes on destroy. */
  constructor() {
    const unsubscribe = alertDiagnostics.subscribeLiveStatus((status) => {
      this.liveStatusSignal.set(status);
    });
    this.destroyRef.onDestroy(unsubscribe);
  }

  /** Returns whether alert eval debug logging is active. */
  isEnabled(): boolean {
    return alertDiagnostics.isEnabled();
  }

  /** Forwards a debug event to the diagnostics sink. */
  log(event: string, payload?: Record<string, unknown>): void {
    alertDiagnostics.log(event, payload);
  }

  /** Appends eval traces to the diagnostics buffer. */
  recordEvalTraces(traces: readonly AlertEvalTrace[]): void {
    alertDiagnostics.recordEvalTraces(traces);
  }

  /** Returns a text dump of the diagnostics buffer. */
  dump(): string {
    return alertDiagnostics.dump();
  }

  /** Returns a structured dump of the diagnostics buffer. */
  dumpObject(): AlertDiagnosticsDump {
    return alertDiagnostics.dumpObject();
  }
}
