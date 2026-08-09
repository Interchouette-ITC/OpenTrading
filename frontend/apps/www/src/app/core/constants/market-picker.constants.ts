// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** Quick-pick pills shown under “Popular by volume”. */
export const MARKET_PICKER_POPULAR_LIMIT = 12;

/** Popular markets fetched at app startup to warm asset icon URLs. */
export const ASSET_ICON_WARMUP_POPULAR_LIMIT = 24;

/** Default browse page size when scanning all exchanges. */
export const MARKET_PICKER_BROWSE_LIMIT = 100;

/** Browse page size for one exchange or when filtering by symbol prefix. */
export const MARKET_PICKER_BROWSE_FILTERED_LIMIT = 500;

export {
  MARKET_PICKER_DEFAULT_PERPETUAL_QUOTE,
  MARKET_PICKER_DEFAULT_SPOT_QUOTE,
  MARKET_PICKER_OTHER_QUOTES,
  MARKET_PICKER_PERPETUAL_QUOTES,
  MARKET_PICKER_PRIMARY_QUOTES,
  QuoteCurrency,
} from '../enums/quote-currency.enum';

export {
  MARKET_PICKER_TABS,
  MarketPickerTab,
} from '../enums/market-picker-tab.enum';
