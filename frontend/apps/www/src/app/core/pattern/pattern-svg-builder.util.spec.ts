// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  horizontalLabelChipWidth,
  legendBox,
  layoutLeftLabelChips,
} from './pattern-svg-builder.util';
import { defaultPlotRect } from './pattern-viewport-pixel.util';

describe('layoutLeftLabelChips', () => {
  it('stacks chips vertically when anchor Y values are far apart but boxes overlap', () => {
    const laidOut = layoutLeftLabelChips([
      { anchorY: 200, label: 'Support', color: '#00c4a7' },
      { anchorY: 210, label: 'Stop loss', color: '#ff5252' },
    ]);
    expect(laidOut).toHaveLength(2);
    expect(laidOut[0].chipY).toBe(182);
    expect(laidOut[1].chipY).toBeGreaterThan(laidOut[0].chipY + 15);
  });

  it('keeps both labels and staggers horizontally when anchor Y is nearly equal', () => {
    const laidOut = layoutLeftLabelChips([
      { anchorY: 200, label: 'Resistance', color: '#ff0' },
      { anchorY: 202, label: 'Invalidation', color: '#f00' },
    ]);
    expect(laidOut).toHaveLength(2);
    expect(laidOut[0].label).toBe('Resistance');
    expect(laidOut[1].label).toBe('Invalidation');
    expect(laidOut[1].chipX).toBeGreaterThan(
      laidOut[0].chipX + horizontalLabelChipWidth(laidOut[0].label),
    );
    expect(laidOut[0].chipY).toBe(laidOut[1].chipY);
  });

  it('places legend below plot bottom and above image bottom margin', () => {
    const plotRect = defaultPlotRect(800, 400);
    const plotBottom = plotRect.y + plotRect.height;
    const svg = legendBox([{ label: 'Target', color: '#0f0' }], plotRect, 400);
    const yMatch = svg.match(/y="(\d+)"/);
    expect(yMatch).not.toBeNull();
    const legendY = Number(yMatch?.[1]);
    expect(legendY).toBeGreaterThanOrEqual(plotBottom + 4);
    expect(legendY).toBeLessThan(400);
  });
});
