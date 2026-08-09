// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  exitPointMarkerAllowed,
  filterLivePatternMarkers,
} from './pattern-live-marker.util';

describe('pattern-live-marker.util', () => {
  it('removes markers on invalidation price', () => {
    const markers = filterLivePatternMarkers(
      [
        {
          kind: 'swing_marker',
          barIndex: 10,
          price: 63_000,
          label: 'head',
        },
      ],
      [63_000],
    );
    expect(markers).toHaveLength(0);
  });

  it('drops geometry-only reversal swings from the live chart', () => {
    const markers = filterLivePatternMarkers(
      [
        {
          kind: 'reversal_swing',
          barIndex: 10,
          price: 64_000,
        },
        {
          kind: 'swing_marker',
          barIndex: 30,
          price: 61_500,
        },
      ],
      [],
    );
    expect(markers).toHaveLength(1);
    expect(markers[0].kind).toBe('swing_marker');
  });

  it('allows exit point when no marker shares the bar', () => {
    expect(
      exitPointMarkerAllowed(20, [
        { kind: 'swing_marker', barIndex: 10, price: 64_000 },
      ]),
    ).toBe(true);
  });

  it('blocks exit point when another marker shares the bar', () => {
    expect(
      exitPointMarkerAllowed(20, [
        { kind: 'swing_marker', barIndex: 20, price: 64_000 },
      ]),
    ).toBe(false);
  });
});
