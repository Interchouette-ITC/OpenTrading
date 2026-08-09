// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { getChartThemeColors } from '../constants/colors';

describe('Chart theme colors', () => {
  it('returns dark layout colors for dark theme', () => {
    const colors = getChartThemeColors('dark');
    expect(colors.axisLabel).toBe('#ffffff');
    expect(colors.layoutText).toBe('#6b7280');
  });

  it('returns light layout colors for light theme', () => {
    const colors = getChartThemeColors('light');
    expect(colors.axisLabel).toBe('#131722');
    expect(colors.layoutText).toBe('#787b86');
  });
});
