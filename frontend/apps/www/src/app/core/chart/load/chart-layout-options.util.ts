// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { type DeepPartial, type TimeChartOptions } from 'lightweight-charts';
import type { ChartThemeColors } from '../../constants/colors';

/** Builds lightweight-charts layout/grid/scale options from theme colors. */
export function buildChartLayoutApplyOptions(
  colors: ChartThemeColors,
): DeepPartial<TimeChartOptions> {
  return {
    layout: {
      textColor: colors.layoutText,
    },
    grid: {
      vertLines: { color: colors.grid },
      horzLines: { color: colors.grid },
    },
    rightPriceScale: {
      borderColor: colors.scaleBorder,
    },
  };
}
