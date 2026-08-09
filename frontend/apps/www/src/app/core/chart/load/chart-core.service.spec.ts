// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import { buildChartCoreBaseOptions } from './chart-core.service';
import {
  CHART_RIGHT_OFFSET_BARS,
  CHART_RIGHT_PRICE_SCALE_MIN_WIDTH,
} from '../../constants/chart.constants';

describe('buildChartCoreBaseOptions', () => {
  it('does not enable rightPriceScale autoScale and sets scale width/offset', () => {
    const options = buildChartCoreBaseOptions(400, 300, true, true, {
      layoutText: '#fff',
      grid: '#111',
      scaleBorder: '#222',
      axisLabel: '#fff',
      refLine: '#333',
      refLineMid: '#444',
    });

    expect('autoScale' in options.rightPriceScale).toBe(false);
    expect(options.rightPriceScale.minimumWidth).toBe(
      CHART_RIGHT_PRICE_SCALE_MIN_WIDTH,
    );
    expect(options.timeScale.shiftVisibleRangeOnNewBar).toBe(false);
    expect(options.timeScale.rightOffset).toBe(CHART_RIGHT_OFFSET_BARS);
  });
});
