// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** Market picker modal tab identifiers. */
export enum MarketPickerTab {
  Search = 'search',
  Spot = 'spot',
  Perpetuals = 'perpetuals',
  Exchanges = 'exchanges',
  Quotes = 'quotes',
}

export const MARKET_PICKER_TABS: ReadonlyArray<{
  id: MarketPickerTab;
  label: string;
}> = [
  { id: MarketPickerTab.Search, label: 'Search' },
  { id: MarketPickerTab.Spot, label: 'Spot' },
  { id: MarketPickerTab.Perpetuals, label: 'Perpetuals' },
  { id: MarketPickerTab.Exchanges, label: 'Exchanges' },
  { id: MarketPickerTab.Quotes, label: 'Quotes' },
];

/** Short scope label for browse status line. */
export const MARKET_PICKER_BROWSE_KIND_LABEL: Partial<
  Record<MarketPickerTab, string>
> = {
  [MarketPickerTab.Spot]: 'spot',
  [MarketPickerTab.Perpetuals]: 'perpetual',
  [MarketPickerTab.Quotes]: 'spot quote',
};
