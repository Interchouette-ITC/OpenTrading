// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  DETAIL_PANEL_MIN_HEIGHT_REM,
  ORDERBOOK_EXPANDED_MIN_HEIGHT_REM,
  WATCHLIST_MIN_HEIGHT_REM,
} from '../../../core/constants/first-load.defaults';
import {
  LAYOUT_FLOOR_SLACK_REM,
  LAYOUT_NEAR_ZERO_REM,
} from './sidebar-layout.constants';
import {
  remAboveFloor,
  remAtOrBelowFloor,
  remNearZero,
} from './sidebar-layout-rem';

/** Drag-start baselines used by fold / unfold planners. */
export interface OrderbookDragBaselines {
  orderbookRem: number;
  listLeftoverRem: number;
  listCompressRem: number;
  listContentRem: number;
  listContentMeasuredRem: number;
  obLeftoverRem: number;
  heightTargetRem: number | null;
}

/**
 * True when expanded OB is at walls floor with list-leftover and
 * ob-leftover≈0 (fold-parked). Ignores detail expand and info-leftover.
 */
export function isOrderbookFoldParked(args: {
  orderBookExpanded: boolean;
  listLeftoverRem: number;
  obLeftoverRem: number;
  orderbookHeightRem: number;
}): boolean {
  return (
    args.orderBookExpanded &&
    args.listLeftoverRem > LAYOUT_NEAR_ZERO_REM &&
    remNearZero(args.obLeftoverRem) &&
    remAtOrBelowFloor(
      args.orderbookHeightRem,
      ORDERBOOK_EXPANDED_MIN_HEIGHT_REM,
    )
  );
}

/** Rem snapshot for walls-floor hold (normalize must not auto-grow). */
export interface OrderbookWallsFloorHeldArgs {
  orderBookExpanded: boolean;
  heightTargetRem: number | null;
  detailExpanded: boolean;
  infoLeftoverRem: number;
  orderbookHeightRem: number;
  obLeftoverRem: number;
  listLeftoverRem: number;
  detailHeightRem: number;
}

/**
 * True when walls-only floor is held while heightTargetRem is still taller
 * (info-leftover reclaim or walls fold).
 */
export function isOrderbookWallsFloorHeld(
  args: OrderbookWallsFloorHeldArgs,
): boolean {
  if (!args.orderBookExpanded) {
    return false;
  }
  const target = args.heightTargetRem;
  if (target == null) {
    return false;
  }
  if (
    !args.detailExpanded &&
    args.infoLeftoverRem > LAYOUT_NEAR_ZERO_REM &&
    args.orderbookHeightRem + LAYOUT_NEAR_ZERO_REM < target
  ) {
    return true;
  }
  if (!remAboveFloor(target, ORDERBOOK_EXPANDED_MIN_HEIGHT_REM)) {
    return false;
  }
  if (
    remAboveFloor(args.orderbookHeightRem, ORDERBOOK_EXPANDED_MIN_HEIGHT_REM)
  ) {
    return false;
  }
  if (args.detailExpanded) {
    if (!remNearZero(args.obLeftoverRem)) {
      return false;
    }
    return remAboveFloor(args.detailHeightRem, DETAIL_PANEL_MIN_HEIGHT_REM);
  }
  return (
    args.infoLeftoverRem > LAYOUT_NEAR_ZERO_REM ||
    args.obLeftoverRem > LAYOUT_NEAR_ZERO_REM ||
    args.listLeftoverRem > LAYOUT_NEAR_ZERO_REM
  );
}

/** Result of planning walls fold on drag-down. */
export interface FoldDownPlan {
  nextHeightRem: number;
  listLeftoverRem: number;
  listCompressRem: number;
}

/** Result of planning list-leftover → height on drag-up. */
export interface UnfoldPlan {
  active: boolean;
  skipReason: string | null;
  grown: number;
  blockedMoveRem: number;
  preferred: number;
}

/** Result of planning list-leftover / list-compress motion. */
export interface ListLeftoverCompressPlan {
  listLeftoverRem: number;
  listCompressRem: number;
  obLeftoverRem: number;
  clamp: 'none' | 'ob-leftover-clamp';
  obLeftoverClampedRem: number;
  mainDeltaRem: number;
  roomCompressRem: number;
  appliedCompressRem: number;
}

/**
 * Plans list-leftover / list-compress changes for a vertical OB drag.
 * Drag-down is capped by start ob-leftover budget; walls-flush expanded is a no-op.
 */
export function planListLeftoverCompressDelta(
  baselines: OrderbookDragBaselines,
  deltaRem: number,
  orderBookExpanded: boolean,
): ListLeftoverCompressPlan {
  const listContentRem = Math.max(
    baselines.listContentRem,
    baselines.listContentMeasuredRem,
  );
  let listLeftover = baselines.listLeftoverRem;
  let compress = baselines.listCompressRem;
  let obLeftover = baselines.obLeftoverRem;
  const maxCompress = Math.max(0, listContentRem - WATCHLIST_MIN_HEIGHT_REM);
  const roomCompressRem = Math.max(0, maxCompress - compress);
  const compressBefore = compress;
  let clamp: 'none' | 'ob-leftover-clamp' = 'none';
  let obLeftoverClampedRem = 0;

  if (deltaRem >= 0) {
    let need = deltaRem;
    const fromListLeftover = Math.min(listLeftover, need);
    listLeftover -= fromListLeftover;
    need -= fromListLeftover;
    if (need > 0) {
      const add = Math.min(roomCompressRem, need);
      compress += add;
      if (!orderBookExpanded) {
        obLeftover += add;
      }
    }
  } else {
    const wallsAtMinExpanded =
      orderBookExpanded &&
      baselines.orderbookRem <=
        ORDERBOOK_EXPANDED_MIN_HEIGHT_REM + LAYOUT_FLOOR_SLACK_REM;
    if (wallsAtMinExpanded) {
      return {
        listLeftoverRem: baselines.listLeftoverRem,
        listCompressRem: baselines.listCompressRem,
        obLeftoverRem: baselines.obLeftoverRem,
        clamp: 'ob-leftover-clamp',
        obLeftoverClampedRem: -deltaRem,
        mainDeltaRem: 0,
        roomCompressRem,
        appliedCompressRem: 0,
      };
    }

    let need = -deltaRem;
    let budget = Math.max(0, baselines.obLeftoverRem);
    const effectiveCompress = Math.min(compress, maxCompress);
    if (compress > effectiveCompress + LAYOUT_NEAR_ZERO_REM) {
      compress = effectiveCompress;
    }
    const fromCompress = Math.min(effectiveCompress, need, budget);
    compress -= fromCompress;
    budget -= fromCompress;
    need -= fromCompress;
    if (need > LAYOUT_NEAR_ZERO_REM && budget > LAYOUT_NEAR_ZERO_REM) {
      const add = Math.min(need, budget);
      listLeftover += add;
      budget -= add;
      need -= add;
    }
    obLeftover = budget;
    if (need > LAYOUT_NEAR_ZERO_REM) {
      obLeftoverClampedRem = need;
      clamp = 'ob-leftover-clamp';
    }
  }

  const mainDelta =
    listLeftover -
    baselines.listLeftoverRem -
    (compress - baselines.listCompressRem);

  return {
    listLeftoverRem: Math.max(0, listLeftover),
    listCompressRem: Math.max(0, compress),
    obLeftoverRem: Math.max(0, obLeftover),
    clamp,
    obLeftoverClampedRem,
    mainDeltaRem: mainDelta,
    roomCompressRem,
    appliedCompressRem: Math.max(0, compress - compressBefore),
  };
}

/**
 * Plans walls fold when flush at mousedown and drag-down frees OB height.
 * Freed rem releases list-compress first; remainder becomes list-leftover.
 */
export function planFoldOrderBookDown(
  baselines: OrderbookDragBaselines,
  deltaRem: number,
): FoldDownPlan | null {
  const dragDownRem = -deltaRem;
  if (
    !remNearZero(baselines.obLeftoverRem) ||
    dragDownRem <= LAYOUT_NEAR_ZERO_REM ||
    baselines.orderbookRem <=
      ORDERBOOK_EXPANDED_MIN_HEIGHT_REM + LAYOUT_FLOOR_SLACK_REM
  ) {
    return null;
  }
  const next = Math.max(
    ORDERBOOK_EXPANDED_MIN_HEIGHT_REM,
    baselines.orderbookRem - dragDownRem,
  );
  const freedTotal = Math.max(0, baselines.orderbookRem - next);
  const contentForCompress = Math.max(
    baselines.listContentRem,
    baselines.listContentMeasuredRem,
  );
  const maxCompress = Math.max(
    0,
    contentForCompress - WATCHLIST_MIN_HEIGHT_REM,
  );
  let compress = Math.min(baselines.listCompressRem, maxCompress);
  let listLeftover = baselines.listLeftoverRem;
  const releaseCompress = Math.min(compress, freedTotal);
  compress -= releaseCompress;
  listLeftover += freedTotal - releaseCompress;
  return {
    nextHeightRem: next,
    listLeftoverRem: Math.max(0, listLeftover),
    listCompressRem: Math.max(0, compress),
  };
}

/** Inputs for in-place OB height growth (grow-down then grow-up). */
export interface ExpandOrderBookPlanArgs {
  desiredRem: number;
  floorRem: number;
  beforeRem: number;
  growDownRoomRem: number;
  signalObLeftoverRem: number;
  listLeftoverRem: number;
  listCompressRem: number;
  listContentRem: number;
  watchlistMinRem: number;
  allowListCompress: boolean;
  /** Main pane rem (page − info handle − detail). Null skips the page-cap clamp. */
  pageMainPaneRem: number | null;
  topHandleRem: number;
}

/** Result of planning in-place OB height growth. */
export interface ExpandOrderBookPlan {
  nextHeightRem: number;
  listLeftoverRem: number;
  listCompressRem: number;
  obLeftoverRem: number;
}

/**
 * Plans listContentRem / listCompressRem when measured content rises.
 * Returns null when no write is needed.
 */
export function planSyncListContentRem(args: {
  listContentRem: number;
  listCompressRem: number;
  measuredRem: number;
  bootstrapPlaceholderRem: number;
}): { listContentRem: number; listCompressRem: number } | null {
  if (args.listContentRem >= args.bootstrapPlaceholderRem) {
    return {
      listContentRem: args.measuredRem,
      listCompressRem: args.listCompressRem,
    };
  }
  if (args.measuredRem <= args.listContentRem + LAYOUT_NEAR_ZERO_REM) {
    return null;
  }
  const delta = args.measuredRem - args.listContentRem;
  const listCompressRem =
    args.listCompressRem > LAYOUT_NEAR_ZERO_REM
      ? args.listCompressRem + delta
      : args.listCompressRem;
  return {
    listContentRem: args.measuredRem,
    listCompressRem,
  };
}

/**
 * Plans grow-down into ob-leftover, then grow-up via list-leftover / optional
 * list-compress, then optional page-cap clamp using list height after compress.
 */
export function planExpandOrderBookInPlace(
  args: ExpandOrderBookPlanArgs,
): ExpandOrderBookPlan {
  const desired = Math.max(args.floorRem, args.desiredRem);
  let signalObLeftover = args.signalObLeftoverRem;
  let listLeftover = args.listLeftoverRem;
  let compress = args.listCompressRem;

  let next = Math.min(desired, args.beforeRem + args.growDownRoomRem);
  const took = Math.max(0, next - args.beforeRem);
  signalObLeftover = Math.max(0, signalObLeftover - took);

  let need = desired - next;
  if (need > 1e-6) {
    const fromListLeftover = Math.min(listLeftover, need);
    if (fromListLeftover > 0) {
      listLeftover -= fromListLeftover;
      next += fromListLeftover;
      need -= fromListLeftover;
    }
    if (args.allowListCompress && need > 1e-6) {
      const maxCompress = Math.max(
        0,
        args.listContentRem - args.watchlistMinRem,
      );
      const add = Math.min(need, Math.max(0, maxCompress - compress));
      if (add > 0) {
        compress += add;
        next += add;
      }
    }
  }

  if (args.pageMainPaneRem != null) {
    const listRem = Math.max(
      args.watchlistMinRem,
      args.listContentRem - compress,
    );
    const pageCap =
      args.pageMainPaneRem - listRem - args.topHandleRem - signalObLeftover;
    if (next > pageCap + 1e-6) {
      next -= next - Math.max(args.floorRem, pageCap);
    }
  }

  return {
    nextHeightRem: Math.max(args.floorRem, next),
    listLeftoverRem: Math.max(0, listLeftover),
    listCompressRem: Math.max(0, compress),
    obLeftoverRem: Math.max(0, signalObLeftover),
  };
}

/**
 * Plans max expanded OB height from grow-down room + free list rem above,
 * capped by the page under a floor list height.
 */
export function planMaxExpandRem(args: {
  floorRem: number;
  orderbookHeightRem: number;
  growDownRem: number;
  listLeftoverRem: number;
  listCompressRem: number;
  listContentRem: number;
  watchlistMinRem: number;
  pageCapRem: number | null;
}): number {
  const maxCompress = Math.max(0, args.listContentRem - args.watchlistMinRem);
  const freeAbove =
    args.listLeftoverRem + Math.max(0, maxCompress - args.listCompressRem);
  let hmax = args.orderbookHeightRem + args.growDownRem + freeAbove;
  if (args.pageCapRem != null) {
    hmax = Math.min(hmax, Math.max(args.floorRem, args.pageCapRem));
  }
  return Math.max(args.floorRem, hmax);
}

/** Plans list-leftover → OB height growth for drag-up when mid is flush. */
export function planUnfoldFromListLeftover(
  baselines: OrderbookDragBaselines,
  deltaRem: number,
): UnfoldPlan {
  const inactive = (skipReason: string): UnfoldPlan => ({
    active: false,
    skipReason,
    grown: 0,
    blockedMoveRem: 0,
    preferred: 0,
  });
  if (!remNearZero(baselines.obLeftoverRem)) {
    return inactive('ob-leftover-not-zero');
  }
  if (deltaRem <= LAYOUT_NEAR_ZERO_REM) {
    return inactive('delta-down');
  }
  if (baselines.listLeftoverRem <= LAYOUT_NEAR_ZERO_REM) {
    return inactive('no-list-leftover');
  }
  const preferredFromTarget =
    baselines.heightTargetRem != null &&
    remAboveFloor(baselines.heightTargetRem, ORDERBOOK_EXPANDED_MIN_HEIGHT_REM)
      ? baselines.heightTargetRem
      : null;
  const preferred =
    preferredFromTarget ?? baselines.orderbookRem + baselines.listLeftoverRem;
  if (baselines.orderbookRem >= preferred - LAYOUT_NEAR_ZERO_REM) {
    return inactive('at-preferred');
  }
  const roomToPreferred = Math.max(0, preferred - baselines.orderbookRem);
  const grown = Math.min(deltaRem, roomToPreferred, baselines.listLeftoverRem);
  const blockedMoveRem = Math.max(0, deltaRem - grown);
  return {
    active: true,
    skipReason: null,
    grown,
    blockedMoveRem,
    preferred,
  };
}
