// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import { paneReadyBlockedReason } from './chart-load-pane-ready.util';

describe('chart-load-pane-ready.util', () => {
  it('blocks when container has zero layout', () => {
    const container = { clientWidth: 0, clientHeight: 100 } as HTMLElement;
    expect(paneReadyBlockedReason(container, null)).toBe('container_zero_size');
  });

  it('blocks when chart has no logical range', () => {
    const container = { clientWidth: 100, clientHeight: 100 } as HTMLElement;
    const chart = {
      timeScale: () => ({
        getVisibleLogicalRange: () => null,
      }),
    };
    expect(paneReadyBlockedReason(container, chart as never)).toBe(
      'no_logical_range',
    );
  });

  it('returns null when container and logical range are ready', () => {
    const container = { clientWidth: 100, clientHeight: 100 } as HTMLElement;
    const chart = {
      timeScale: () => ({
        getVisibleLogicalRange: () => ({ from: 0, to: 99 }),
      }),
    };
    expect(paneReadyBlockedReason(container, chart as never)).toBeNull();
  });
});
