// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { INDICATOR_MID_LEVEL } from './chart.constants';
import { CHART_PALETTE } from './colors';

// Shared indicator configuration for both in-view charts and export charts.

// ——— Indicator line colors (single source: colors.ts CHART_PALETTE) ———
export const RSI_LINE_COLOR = CHART_PALETTE.purple;

export const MFI_LINE_COLOR = CHART_PALETTE.purpleViolet;

export const STOCH_RSI_COLOR_K = CHART_PALETTE.purple;
export const STOCH_RSI_COLOR_D = CHART_PALETTE.cyan;

export const ATR_LINE_COLOR = CHART_PALETTE.violet;
export const ADX_LINE_COLOR = CHART_PALETTE.orange;
export const CMF_LINE_COLOR = CHART_PALETTE.orange;
export const EOM_LINE_COLOR = CHART_PALETTE.orange;
export const PVI_COLOR = CHART_PALETTE.orange;

export const WT_COLOR_WT1 = CHART_PALETTE.blue;
export const WT_COLOR_WT2 = CHART_PALETTE.orangeAlt;

export const VWAP_LINE_COLOR = CHART_PALETTE.red;

// ——— Indicator parameters (non-color) ———
export const RSI_PERIOD = 14;
export const RSI_ZONE_LOW = 30;
export const RSI_ZONE_HIGH = 70;
export const RSI_SCALE_MIN = 10;
export const RSI_SCALE_MAX = 90;

export const MFI_PERIOD = 14;
export const MFI_ZONE_LOW = 20;
export const MFI_ZONE_HIGH = 80;
export const MFI_SCALE_MIN = 10;
export const MFI_SCALE_MAX = 90;

export const STOCH_RSI_RSI_PERIOD = 14;
export const STOCH_RSI_STOCH_PERIOD = 14;
export const STOCH_RSI_SMOOTH_K = 3;
export const STOCH_RSI_SMOOTH_D = 3;
export const STOCH_RSI_ZONE_LOW = 20;
export const STOCH_RSI_ZONE_HIGH = 80;
export const STOCH_RSI_SCALE_MIN = -10;
export const STOCH_RSI_SCALE_MAX = 110;

export const BOLLINGER_PERIOD = 20;
export const BOLLINGER_MULT = 2;

export const ATR_PERIOD = 14;
export const ADX_PERIOD = 14;

export const BREAKOUT_PERIOD_DEFAULT = 20;
export const BREAKOUT_SMOOTH_BARS = 5;
export const CMF_PERIOD = 20;
export const EOM_PERIOD = 14;
export const VOLUME_MA_PERIOD = 20;

export const PRICE_SMA_PERIOD = 20;
export const PRICE_EMA_PERIOD = 12;

export const WT_ZONE_LOW = -60;
export const WT_ZONE_HIGH = 60;
export const WT_SCALE_MIN = -120;
export const WT_SCALE_MAX = 120;

export { INDICATOR_MID_LEVEL };
