// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  DETAIL_PANEL_MIN_HEIGHT_REM,
  ORDERBOOK_COLLAPSED_HEIGHT_REM,
} from '../../../core/constants/first-load.defaults';

/** DOM selectors for widgetbar layout elements. */
export const SEL_WIDGET_WATCHLIST = '[data-test-id-widget-type="watchlist"]';
export const SEL_WIDGET_DETAIL = '[data-test-id-widget-type="detail"]';
export const SEL_WIDGET_OB = '[data-test-id-widget-type="orderbook"]';
export const SEL_WIDGETBAR_OB_LEFTOVER =
  '[data-test-id="widgetbar-ob-leftover"]';
export const SEL_WIDGETBAR_INFO_LEFTOVER =
  '[data-test-id="widgetbar-info-leftover"]';
export const SEL_DETAIL_HEADER = '[data-test-id="detail-section-header"]';
export const SEL_DETAIL_LOADING_BLOCK = `${SEL_WIDGET_DETAIL} .detail__loading-block`;
export const SEL_WIDGETBAR_LIST_LEFTOVER =
  '[data-test-id="widgetbar-list-leftover"]';
/** Order-book move handle (inside the order-book section). */
export const SEL_ORDERBOOK_MOVE_HANDLE = '[data-test-id="widgetbar-ob-handle"]';

/** CSS custom property names for the widgetbar page layout. */
export const CSS_DETAIL_HEIGHT = '--detail-height-rem';
export const CSS_INFO_LEFTOVER = '--info-leftover-rem';
export const CSS_OB_LEFTOVER = '--ob-leftover-rem';
export const CSS_ORDERBOOK_SLOT = '--orderbook-slot-rem';
export const CSS_LIST_LEFTOVER = '--list-leftover-rem';
export const CSS_LIST_COMPRESS = '--list-compress-rem';
export const CSS_LIST_CONTENT = '--list-content-rem';

/** Rem tolerance used to test "larger than minimum" — avoids floating-point == checks. */
export const DETAIL_MIN_EPSILON = DETAIL_PANEL_MIN_HEIGHT_REM + 0.01;

/** Treat rem below this as an empty leftover (list / ob / info). */
export const LAYOUT_NEAR_ZERO_REM = 0.05;
/** Slack when comparing a height to a floor (walls / panel min). */
export const LAYOUT_FLOOR_SLACK_REM = 0.5;

/** Throttle for OB drag-move console logs when debug is on. */
export const OB_DRAG_LOG_THROTTLE_MS = 120;
/** Throttle for OB drag-move lines when upward travel is blocked mid-gesture. */
export const OB_DRAG_BLOCKED_LOG_THROTTLE_MS = 40;
/** Rem tolerance used to test "expanded" order book — above collapsed header. */
export const OB_EXPANDED_EPSILON = ORDERBOOK_COLLAPSED_HEIGHT_REM + 0.01;
/** Throttle interval for drag-move log lines (expanded drag — ~8fps). */
export const INFO_DRAG_LOG_THROTTLE_MS = 120;
/** Throttle interval for collapsed drag-move log lines (collapsed drag — ~25fps). */
export const INFO_COLLAPSED_DRAG_LOG_THROTTLE_MS = 40;
