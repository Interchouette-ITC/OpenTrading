// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  disableOtTiming,
  enableOtTiming,
  isOtTimingEnabled,
  otTimingBeginLoad,
  otTimingEnd,
  otTimingMark,
  otTimingSpan,
  otTimingSummary,
} from './ot-timing';

describe('ot-timing', () => {
  afterEach(() => {
    disableOtTiming();
    vi.restoreAllMocks();
  });

  it('enableOtTiming turns logging on', () => {
    expect(isOtTimingEnabled()).toBe(false);
    enableOtTiming();
    expect(isOtTimingEnabled()).toBe(true);
  });

  it('mark/end records duration and summary table', () => {
    enableOtTiming();
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const table = vi
      .spyOn(console, 'table')
      .mockImplementation(() => undefined);
    otTimingBeginLoad('test:load');
    otTimingMark('paint', 'pane_price');
    otTimingEnd('paint', 'pane_price');
    otTimingSpan('pane:rsi:setData', 12.5, { section: 'pane_rsi' });
    otTimingSummary('test:load');
    expect(log).toHaveBeenCalled();
    expect(table).toHaveBeenCalled();
    const rows = table.mock.calls[0]?.[0] as Array<{ section: string }>;
    expect(rows.some((row) => row.section === 'pane_price')).toBe(true);
    expect(rows.some((row) => row.section === 'pane_rsi')).toBe(true);
  });
});
