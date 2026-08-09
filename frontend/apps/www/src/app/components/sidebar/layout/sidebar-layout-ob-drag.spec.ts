// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  isOrderbookFoldParked,
  isOrderbookWallsFloorHeld,
  planExpandOrderBookInPlace,
  planFoldOrderBookDown,
  planListLeftoverCompressDelta,
  planMaxExpandRem,
  planSyncListContentRem,
  planUnfoldFromListLeftover,
  type OrderbookDragBaselines,
} from './sidebar-layout-ob-drag';

function baselines(
  partial: Partial<OrderbookDragBaselines> = {},
): OrderbookDragBaselines {
  return {
    orderbookRem: 30,
    listLeftoverRem: 0,
    listCompressRem: 4,
    listContentRem: 20,
    listContentMeasuredRem: 20,
    obLeftoverRem: 0,
    heightTargetRem: 30,
    ...partial,
  };
}

describe('planFoldOrderBookDown', () => {
  it('returns null when ob-leftover was open at drag-start', () => {
    expect(
      planFoldOrderBookDown(baselines({ obLeftoverRem: 1 }), -5),
    ).toBeNull();
  });

  it('returns null when drag is not down', () => {
    expect(planFoldOrderBookDown(baselines(), 2)).toBeNull();
  });

  it('releases list-compress before parking list-leftover', () => {
    const plan = planFoldOrderBookDown(
      baselines({
        orderbookRem: 30,
        listCompressRem: 4,
        listLeftoverRem: 1,
        obLeftoverRem: 0,
      }),
      -10,
    );
    expect(plan).not.toBeNull();
    expect(plan!.nextHeightRem).toBe(20);
    // freed 10: release 4 compress first, park 6 as leftover (+ prior 1)
    expect(plan!.listCompressRem).toBe(0);
    expect(plan!.listLeftoverRem).toBe(7);
  });

  it('stops at walls floor', () => {
    const plan = planFoldOrderBookDown(
      baselines({ orderbookRem: 10, listCompressRem: 0 }),
      -20,
    );
    expect(plan).not.toBeNull();
    expect(plan!.nextHeightRem).toBe(6.5);
  });
});

describe('isOrderbookFoldParked', () => {
  it('is true only for expanded walls + list-leftover + flush mid', () => {
    expect(
      isOrderbookFoldParked({
        orderBookExpanded: true,
        listLeftoverRem: 2,
        obLeftoverRem: 0,
        orderbookHeightRem: 6.5,
      }),
    ).toBe(true);
    expect(
      isOrderbookFoldParked({
        orderBookExpanded: true,
        listLeftoverRem: 2,
        obLeftoverRem: 1,
        orderbookHeightRem: 6.5,
      }),
    ).toBe(false);
  });
});

describe('isOrderbookWallsFloorHeld', () => {
  const base = {
    orderBookExpanded: true,
    heightTargetRem: 30,
    detailExpanded: false,
    infoLeftoverRem: 0,
    orderbookHeightRem: 6.5,
    obLeftoverRem: 0,
    listLeftoverRem: 0,
    detailHeightRem: 8,
  };

  it('holds collapsed Info leftover below preferred target', () => {
    expect(
      isOrderbookWallsFloorHeld({
        ...base,
        infoLeftoverRem: 3,
        orderbookHeightRem: 20,
      }),
    ).toBe(true);
  });

  it('holds collapsed reclaim at walls with list-leftover', () => {
    expect(
      isOrderbookWallsFloorHeld({
        ...base,
        listLeftoverRem: 2,
      }),
    ).toBe(true);
  });

  it('is false when not expanded', () => {
    expect(
      isOrderbookWallsFloorHeld({
        ...base,
        orderBookExpanded: false,
        listLeftoverRem: 2,
      }),
    ).toBe(false);
  });

  it('is false when height target is null', () => {
    expect(
      isOrderbookWallsFloorHeld({
        ...base,
        heightTargetRem: null,
        listLeftoverRem: 2,
      }),
    ).toBe(false);
  });

  it('is false for expanded detail when mid is not flush', () => {
    expect(
      isOrderbookWallsFloorHeld({
        ...base,
        detailExpanded: true,
        detailHeightRem: 12,
        obLeftoverRem: 1,
      }),
    ).toBe(false);
  });

  it('is false when OB is above walls floor', () => {
    expect(
      isOrderbookWallsFloorHeld({
        ...base,
        orderbookHeightRem: 20,
        listLeftoverRem: 2,
      }),
    ).toBe(false);
  });

  it('holds expanded Info reclaim at walls with flush mid', () => {
    expect(
      isOrderbookWallsFloorHeld({
        ...base,
        detailExpanded: true,
        detailHeightRem: 12,
        obLeftoverRem: 0,
      }),
    ).toBe(true);
  });
});

describe('planUnfoldFromListLeftover', () => {
  it('skips when mid is not flush', () => {
    const plan = planUnfoldFromListLeftover(
      baselines({ obLeftoverRem: 0.5, listLeftoverRem: 8 }),
      4,
    );
    expect(plan.active).toBe(false);
    expect(plan.skipReason).toBe('ob-leftover-not-zero');
  });

  it('grows height from list-leftover toward preferred', () => {
    const plan = planUnfoldFromListLeftover(
      baselines({
        orderbookRem: 10,
        listLeftoverRem: 8,
        heightTargetRem: 30,
        obLeftoverRem: 0,
      }),
      5,
    );
    expect(plan.active).toBe(true);
    expect(plan.grown).toBe(5);
    expect(plan.preferred).toBe(30);
    expect(plan.blockedMoveRem).toBe(0);
  });

  it('reports blockedMoveRem when delta exceeds leftover room', () => {
    const plan = planUnfoldFromListLeftover(
      baselines({
        orderbookRem: 10,
        listLeftoverRem: 3,
        heightTargetRem: 30,
        obLeftoverRem: 0,
      }),
      8,
    );
    expect(plan.active).toBe(true);
    expect(plan.grown).toBe(3);
    expect(plan.blockedMoveRem).toBe(5);
  });

  it('skips when already at preferred', () => {
    const plan = planUnfoldFromListLeftover(
      baselines({
        orderbookRem: 30,
        listLeftoverRem: 8,
        heightTargetRem: 30,
        obLeftoverRem: 0,
      }),
      4,
    );
    expect(plan.active).toBe(false);
    expect(plan.skipReason).toBe('at-preferred');
  });
});

describe('planListLeftoverCompressDelta', () => {
  it('caps walls-flush expanded drag-down as clamp no-op', () => {
    const plan = planListLeftoverCompressDelta(
      baselines({ orderbookRem: 6.5, obLeftoverRem: 0 }),
      -3,
      true,
    );
    expect(plan.clamp).toBe('ob-leftover-clamp');
    expect(plan.mainDeltaRem).toBe(0);
    expect(plan.obLeftoverClampedRem).toBe(3);
  });

  it('climbs by consuming list-leftover then compress', () => {
    const plan = planListLeftoverCompressDelta(
      baselines({
        listLeftoverRem: 2,
        listCompressRem: 0,
        listContentRem: 20,
        obLeftoverRem: 0,
      }),
      5,
      true,
    );
    expect(plan.listLeftoverRem).toBe(0);
    expect(plan.listCompressRem).toBe(3);
    expect(plan.appliedCompressRem).toBe(3);
  });

  it('drag-down releases compress before growing list-leftover', () => {
    const plan = planListLeftoverCompressDelta(
      baselines({
        orderbookRem: 20,
        listLeftoverRem: 1,
        listCompressRem: 4,
        listContentRem: 20,
        obLeftoverRem: 10,
      }),
      -6,
      true,
    );
    expect(plan.listCompressRem).toBe(0);
    expect(plan.listLeftoverRem).toBe(3);
    expect(plan.obLeftoverRem).toBe(4);
  });
});

describe('planExpandOrderBookInPlace', () => {
  it('grows down into leftover then up via list-leftover', () => {
    const plan = planExpandOrderBookInPlace({
      desiredRem: 40,
      floorRem: 2.5,
      beforeRem: 20,
      growDownRoomRem: 5,
      signalObLeftoverRem: 5,
      listLeftoverRem: 10,
      listCompressRem: 0,
      listContentRem: 20,
      watchlistMinRem: 8,
      allowListCompress: false,
      pageMainPaneRem: null,
      topHandleRem: 2,
    });
    expect(plan.nextHeightRem).toBe(35);
    expect(plan.obLeftoverRem).toBe(0);
    expect(plan.listLeftoverRem).toBe(0);
  });

  it('page-cap uses list height after compress', () => {
    const plan = planExpandOrderBookInPlace({
      desiredRem: 50,
      floorRem: 2.5,
      beforeRem: 10,
      growDownRoomRem: 0,
      signalObLeftoverRem: 0,
      listLeftoverRem: 0,
      listCompressRem: 0,
      listContentRem: 30,
      watchlistMinRem: 8,
      allowListCompress: true,
      // mainPane 60, topHandle 2 → after compress listRem drops → room for book
      pageMainPaneRem: 60,
      topHandleRem: 2,
    });
    // maxCompress 22 → next 32; listRem 8; pageCap 60-8-2-0=50 → next stays 32
    expect(plan.nextHeightRem).toBe(32);
    expect(plan.listCompressRem).toBe(22);
  });

  it('clamps nextHeightRem when page-cap is tight after compress', () => {
    const plan = planExpandOrderBookInPlace({
      desiredRem: 50,
      floorRem: 2.5,
      beforeRem: 10,
      growDownRoomRem: 0,
      signalObLeftoverRem: 0,
      listLeftoverRem: 0,
      listCompressRem: 0,
      listContentRem: 20,
      watchlistMinRem: 8,
      allowListCompress: true,
      pageMainPaneRem: 30,
      topHandleRem: 2,
    });
    // maxCompress 12 → next 22; listRem 8; pageCap 30-8-2-0=20 → clamps to 20
    expect(plan.nextHeightRem).toBe(20);
    expect(plan.listCompressRem).toBe(12);
  });

  it('compresses list when allowListCompress and leftover exhausted', () => {
    const plan = planExpandOrderBookInPlace({
      desiredRem: 40,
      floorRem: 2.5,
      beforeRem: 20,
      growDownRoomRem: 0,
      signalObLeftoverRem: 0,
      listLeftoverRem: 5,
      listCompressRem: 0,
      listContentRem: 20,
      watchlistMinRem: 8,
      allowListCompress: true,
      pageMainPaneRem: null,
      topHandleRem: 0,
    });
    expect(plan.nextHeightRem).toBe(37);
    expect(plan.listLeftoverRem).toBe(0);
    expect(plan.listCompressRem).toBe(12);
  });
});

describe('planMaxExpandRem', () => {
  it('sums grow-down and free-above then applies page cap', () => {
    expect(
      planMaxExpandRem({
        floorRem: 2.5,
        orderbookHeightRem: 10,
        growDownRem: 5,
        listLeftoverRem: 4,
        listCompressRem: 0,
        listContentRem: 20,
        watchlistMinRem: 8,
        pageCapRem: 30,
      }),
    ).toBe(30);
  });
});

describe('planSyncListContentRem', () => {
  it('replaces bootstrap placeholder', () => {
    expect(
      planSyncListContentRem({
        listContentRem: 999,
        listCompressRem: 0,
        measuredRem: 18,
        bootstrapPlaceholderRem: 999,
      }),
    ).toEqual({ listContentRem: 18, listCompressRem: 0 });
  });

  it('raises compress with content when already compressing', () => {
    expect(
      planSyncListContentRem({
        listContentRem: 16,
        listCompressRem: 2,
        measuredRem: 20,
        bootstrapPlaceholderRem: 999,
      }),
    ).toEqual({ listContentRem: 20, listCompressRem: 6 });
  });

  it('returns null when measured is not higher', () => {
    expect(
      planSyncListContentRem({
        listContentRem: 18,
        listCompressRem: 1,
        measuredRem: 18,
        bootstrapPlaceholderRem: 999,
      }),
    ).toBeNull();
  });
});
