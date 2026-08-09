// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { LAYOUT_NEAR_ZERO_REM } from './sidebar-layout.constants';

/** Inputs for shedding stack overflow into leftovers / heights / compress. */
export interface FitStackPlanArgs {
  pageRem: number;
  listRem: number;
  topHandleRem: number;
  infoHandleRem: number;
  listLeftoverRem: number;
  obLeftoverRem: number;
  infoLeftoverRem: number;
  orderbookSlotRem: number;
  detailRem: number;
  detailExpanded: boolean;
  orderBookExpanded: boolean;
  showOrderBookSection: boolean;
  foldParked: boolean;
  listCompressRem: number;
  orderbookHeightTargetRem: number | null;
  orderbookExpandedMinRem: number;
  detailPanelMinRem: number;
  watchlistMinRem: number;
}

/** Result of planning a stack overflow shed. Null when no overflow. */
export interface FitStackPlan {
  listLeftoverRem: number;
  obLeftoverRem: number;
  infoLeftoverRem: number;
  /** Set when expanded OB height was cut. */
  orderbookHeightRem: number | null;
  /** Set when expanded detail height was cut. */
  detailHeightRem: number | null;
  /** Absolute list-compress rem after any list cut. */
  listCompressRem: number;
  /** Preferred height to remember when OB was cut above walls. */
  noteHeightTargetRem: number | null;
}

/**
 * Plans rem cuts when the stack overflows the page. Order: ob-leftover →
 * list-leftover (unless fold-parked) → expanded OB → expanded detail (OB
 * collapsed only) → list compress (unless fold-parked) → expanded info-leftover.
 */
export function planFitStackToPage(
  args: FitStackPlanArgs,
): FitStackPlan | null {
  let listLeftover = args.listLeftoverRem;
  let obLeftover = args.obLeftoverRem;
  let infoLeftover = args.infoLeftoverRem;
  let orderbook = args.orderbookSlotRem;
  let detail = args.detailRem;
  let listCompress = args.listCompressRem;
  let orderbookHeightRem: number | null = null;
  let detailHeightRem: number | null = null;
  let noteHeightTargetRem: number | null = null;

  let overflow =
    args.listRem +
    listLeftover +
    args.topHandleRem +
    orderbook +
    obLeftover +
    args.infoHandleRem +
    detail +
    infoLeftover -
    args.pageRem;
  if (overflow <= LAYOUT_NEAR_ZERO_REM) {
    return null;
  }

  const obLeftoverCut = Math.min(obLeftover, overflow);
  obLeftover -= obLeftoverCut;
  overflow -= obLeftoverCut;

  if (overflow > LAYOUT_NEAR_ZERO_REM && listLeftover > 0 && !args.foldParked) {
    const listLeftoverCut = Math.min(listLeftover, overflow);
    listLeftover -= listLeftoverCut;
    overflow -= listLeftoverCut;
  }

  if (
    overflow > LAYOUT_NEAR_ZERO_REM &&
    args.showOrderBookSection &&
    args.orderBookExpanded
  ) {
    const beforeCut = orderbook;
    const obCut = Math.min(
      Math.max(0, orderbook - args.orderbookExpandedMinRem),
      overflow,
    );
    orderbook -= obCut;
    overflow -= obCut;
    if (obCut > 0.01) {
      noteHeightTargetRem = Math.max(
        args.orderbookHeightTargetRem ?? 0,
        beforeCut,
      );
    }
    orderbookHeightRem = orderbook;
  }

  if (
    overflow > LAYOUT_NEAR_ZERO_REM &&
    args.detailExpanded &&
    !args.orderBookExpanded
  ) {
    const detailCut = Math.min(
      Math.max(0, detail - args.detailPanelMinRem),
      overflow,
    );
    detail -= detailCut;
    overflow -= detailCut;
    detailHeightRem = detail;
  }

  if (overflow > LAYOUT_NEAR_ZERO_REM && !args.foldParked) {
    const listCut = Math.min(
      Math.max(0, args.listRem - args.watchlistMinRem),
      overflow,
    );
    if (listCut > 0) {
      listCompress += listCut;
      overflow -= listCut;
    }
  }

  if (
    overflow > LAYOUT_NEAR_ZERO_REM &&
    infoLeftover > 0 &&
    args.detailExpanded
  ) {
    const bottomCut = Math.min(infoLeftover, overflow);
    infoLeftover -= bottomCut;
  }

  return {
    listLeftoverRem: Math.max(0, listLeftover),
    obLeftoverRem: Math.max(0, obLeftover),
    infoLeftoverRem: Math.max(0, infoLeftover),
    orderbookHeightRem,
    detailHeightRem,
    listCompressRem: Math.max(0, listCompress),
    noteHeightTargetRem,
  };
}

/** Inputs for clamping expanded OB + list-leftover into the main-pane budget. */
export interface ClampExpandedOrderbookPlanArgs {
  budgetRem: number;
  listLeftoverRem: number;
  orderbookHeightRem: number;
  wallsFloorRem: number;
  collapsedFloorRem: number;
  /** When true, do not shed list-leftover (fold / walls-floor park). */
  protectListLeftover: boolean;
  heightTargetRem: number | null;
}

/** Result of planning an expanded OB main-pane clamp. */
export interface ClampExpandedOrderbookPlan {
  listLeftoverRem: number;
  orderbookHeightRem: number;
  noteHeightTargetRem: number | null;
}

/**
 * Plans list-leftover / OB height cuts when the main pane is short.
 * Walls-floor under-budget path snaps OB to walls and may cut list-leftover.
 */
export function planClampExpandedOrderbookHeight(
  args: ClampExpandedOrderbookPlanArgs,
): ClampExpandedOrderbookPlan {
  let listLeftover = args.listLeftoverRem;
  let orderbookRem = args.orderbookHeightRem;
  const heightBeforeClamp = orderbookRem;
  const shedFloor =
    heightBeforeClamp + LAYOUT_NEAR_ZERO_REM >= args.wallsFloorRem
      ? args.wallsFloorRem
      : Math.max(args.collapsedFloorRem, heightBeforeClamp);
  let noteHeightTargetRem: number | null = null;

  if (
    args.budgetRem < args.wallsFloorRem &&
    heightBeforeClamp + LAYOUT_NEAR_ZERO_REM >= args.wallsFloorRem
  ) {
    const need = args.wallsFloorRem - args.budgetRem;
    listLeftover = Math.max(0, listLeftover - need);
    if (heightBeforeClamp > args.wallsFloorRem + 0.01) {
      noteHeightTargetRem = Math.max(
        args.heightTargetRem ?? 0,
        heightBeforeClamp,
      );
    }
    return {
      listLeftoverRem: listLeftover,
      orderbookHeightRem: args.wallsFloorRem,
      noteHeightTargetRem,
    };
  }

  const overflow = listLeftover + orderbookRem - args.budgetRem;
  if (overflow > 0) {
    const listLeftoverCut = args.protectListLeftover
      ? 0
      : Math.min(listLeftover, overflow);
    listLeftover -= listLeftoverCut;
    const still = overflow - listLeftoverCut;
    if (still > 0) {
      orderbookRem = Math.max(shedFloor, orderbookRem - still);
    }
  }
  if (orderbookRem + 0.01 < heightBeforeClamp) {
    noteHeightTargetRem = Math.max(
      args.heightTargetRem ?? 0,
      heightBeforeClamp,
    );
  }
  return {
    listLeftoverRem: Math.max(0, listLeftover),
    orderbookHeightRem: Math.max(args.collapsedFloorRem, orderbookRem),
    noteHeightTargetRem,
  };
}
