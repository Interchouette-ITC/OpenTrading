// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, computed, inject } from '@angular/core';
import { DisplaySettingsService } from './display-settings.service';
import {
  browserIanaTimeZone,
  datePipeOffsetForTimeZone,
  formatTimeZoneHint,
  isValidIanaTimeZone,
  shortTimeZoneLabel,
} from './clock-timezone.util';

/** Topbar clock UTC/local/custom display and DatePipe offset. */
@Injectable({
  providedIn: 'root',
})
export class ClockDisplayService {
  private readonly displaySettings = inject(DisplaySettingsService);

  readonly clockMode = this.displaySettings.clockMode;
  readonly clockTimeZone = computed(
    () => this.displaySettings.settings().clockTimeZone,
  );

  /** IANA zone used to render the clock for the current mode. */
  readonly activeTimeZone = computed((): string => {
    const mode = this.clockMode();
    if (mode === 'utc') return 'UTC';
    if (mode === 'custom') {
      const custom = this.clockTimeZone()?.trim();
      if (custom && isValidIanaTimeZone(custom)) return custom;
      return browserIanaTimeZone();
    }
    return browserIanaTimeZone();
  });

  /** Device timezone — always, for the Local settings option. */
  readonly browserTimeZoneHint = computed(() =>
    formatTimeZoneHint(browserIanaTimeZone()),
  );

  /** Suffix after the top bar clock (UTC, CET, etc.). */
  readonly timezoneSuffix = computed((): string | null => {
    const mode = this.clockMode();
    if (mode === 'utc') return 'UTC';
    return shortTimeZoneLabel(this.activeTimeZone());
  });

  readonly datePipeOffset = computed((): string | undefined => {
    const mode = this.clockMode();
    if (mode === 'utc') return '+0000';
    return datePipeOffsetForTimeZone(this.activeTimeZone());
  });

  readonly toggleAriaLabel = computed((): string => {
    const mode = this.clockMode();
    if (mode === 'utc') {
      return 'Show local time (currently UTC)';
    }
    if (mode === 'custom') {
      const suffix = this.timezoneSuffix();
      return `Show UTC (currently ${suffix ?? 'custom timezone'})`;
    }
    const suffix = this.timezoneSuffix();
    return `Show UTC (currently ${suffix ?? 'local time'})`;
  });

  /** Custom time zone hint. */
  customTimeZoneHint(timeZone: string): string {
    const trimmed = timeZone.trim();
    if (!trimmed) return 'Enter an IANA timezone (e.g. Europe/Paris)';
    if (!isValidIanaTimeZone(trimmed)) {
      return 'Invalid timezone — use an IANA name such as Europe/Paris';
    }
    return formatTimeZoneHint(trimmed);
  }

  /** Toggles . */
  toggle(): void {
    this.displaySettings.toggleClockMode();
  }
}
