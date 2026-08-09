// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  MARKET_PICKER_DEFAULT_PERPETUAL_QUOTE,
  MARKET_PICKER_DEFAULT_SPOT_QUOTE,
  type QuoteCurrency,
} from '../enums/quote-currency.enum';
import {
  MARKET_PICKER_BROWSE_KIND_LABEL,
  MarketPickerTab,
} from '../enums/market-picker-tab.enum';
import { MarketType } from './market-type.util';

/** Whether is browse market tab. */
export function isBrowseMarketTab(tab: MarketPickerTab): boolean {
  return (
    tab === MarketPickerTab.Quotes ||
    tab === MarketPickerTab.Spot ||
    tab === MarketPickerTab.Perpetuals
  );
}

/** Whether is spot browse tab. */
export function isSpotBrowseTab(tab: MarketPickerTab): boolean {
  return tab === MarketPickerTab.Spot || tab === MarketPickerTab.Quotes;
}

/** Market type for tab. */
export function marketTypeForTab(tab: MarketPickerTab): MarketType | null {
  switch (tab) {
    case MarketPickerTab.Spot:
    case MarketPickerTab.Quotes:
      return MarketType.Spot;
    case MarketPickerTab.Perpetuals:
      return MarketType.Perpetual;
    default:
      return null;
  }
}

/** Default settlement quote when a browse tab opens with no selection. */
export function defaultQuoteForTab(tab: MarketPickerTab): QuoteCurrency | null {
  switch (tab) {
    case MarketPickerTab.Spot:
    case MarketPickerTab.Quotes:
      return MARKET_PICKER_DEFAULT_SPOT_QUOTE;
    case MarketPickerTab.Perpetuals:
      return MARKET_PICKER_DEFAULT_PERPETUAL_QUOTE;
    default:
      return null;
  }
}

/** Selected quote, or the tab default when browse modes imply one. */
export function effectiveQuoteForTab(
  tab: MarketPickerTab,
  selected: QuoteCurrency | null,
): QuoteCurrency | null {
  return selected ?? defaultQuoteForTab(tab);
}

/** Default quote for API browse filtered by market type. */
export function defaultQuoteForMarketType(
  marketType: MarketType,
): QuoteCurrency {
  return marketType === MarketType.Perpetual
    ? MARKET_PICKER_DEFAULT_PERPETUAL_QUOTE
    : MARKET_PICKER_DEFAULT_SPOT_QUOTE;
}

/** Short label for the browse scope line (e.g. “spot”, “perpetual”). */
export function browseMarketKindLabel(tab: MarketPickerTab): string | null {
  return MARKET_PICKER_BROWSE_KIND_LABEL[tab] ?? null;
}
