// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  CSS_DETAIL_HEIGHT,
  CSS_INFO_LEFTOVER,
  CSS_LIST_COMPRESS,
  CSS_LIST_CONTENT,
  CSS_LIST_LEFTOVER,
  CSS_OB_LEFTOVER,
  CSS_ORDERBOOK_SLOT,
} from './sidebar-layout.constants';

/** Rem values written during an order-book header drag. */
export interface OrderbookDragPaintRems {
  orderbookSlotRem: number;
  listLeftoverRem: number;
  listCompressRem: number;
  listContentRem: number;
  obLeftoverRem: number;
  /** Frozen at drag-start — OB drag does not mutate info leftover / detail slot. */
  infoLeftoverRem: number;
  detailSlotRem: number;
}

/** Writes `--orderbook-slot-rem` on the page element. */
export function paintOrderbookSlotCss(
  page: HTMLElement,
  orderbookSlotRem: number,
): void {
  page.style.setProperty(CSS_ORDERBOOK_SLOT, `${orderbookSlotRem}rem`);
}

/**
 * Writes OB slot + list/leftover CSS during an OB-header drag.
 * Keeps info-leftover and detail height at the drag-start snapshot.
 */
export function paintOrderbookDragCss(
  page: HTMLElement,
  rems: OrderbookDragPaintRems,
): void {
  paintOrderbookSlotCss(page, rems.orderbookSlotRem);
  page.style.setProperty(CSS_LIST_LEFTOVER, `${rems.listLeftoverRem}rem`);
  page.style.setProperty(CSS_LIST_COMPRESS, `${rems.listCompressRem}rem`);
  page.style.setProperty(CSS_LIST_CONTENT, `${rems.listContentRem}rem`);
  page.style.setProperty(CSS_OB_LEFTOVER, `${rems.obLeftoverRem}rem`);
  page.style.setProperty(CSS_INFO_LEFTOVER, `${rems.infoLeftoverRem}rem`);
  page.style.setProperty(CSS_DETAIL_HEIGHT, `${rems.detailSlotRem}rem`);
}
