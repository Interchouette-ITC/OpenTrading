// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OrderBookTickGroup } from '../market/order-book.util';

/** Visible depth levels when the order book panel is expanded. */
export const ORDER_BOOK_EXPANDED_DEPTH = 25;

/** Duration (ms) to highlight changed depth levels. */
export const ORDER_BOOK_FLASH_MS = 400;

export const ORDER_BOOK_TICK_GROUP_OPTIONS: {
  value: OrderBookTickGroup;
  label: string;
}[] = [
  { value: 'auto', label: 'Auto' },
  { value: '0.0001', label: '0.0001' },
  { value: '0.01', label: '0.01' },
  { value: '0.1', label: '0.1' },
  { value: '1', label: '1' },
  { value: '10', label: '10' },
  { value: '100', label: '100' },
  { value: '1000', label: '1000' },
];
