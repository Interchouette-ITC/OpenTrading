// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  planClampExpandedOrderbookHeight,
  planFitStackToPage,
  type FitStackPlanArgs,
} from './sidebar-layout-fit-stack';

function args(partial: Partial<FitStackPlanArgs> = {}): FitStackPlanArgs {
  return {
    pageRem: 100,
    listRem: 40,
    topHandleRem: 2,
    infoHandleRem: 2,
    listLeftoverRem: 0,
    obLeftoverRem: 0,
    infoLeftoverRem: 0,
    orderbookSlotRem: 30,
    detailRem: 20,
    detailExpanded: true,
    orderBookExpanded: true,
    showOrderBookSection: true,
    foldParked: false,
    listCompressRem: 0,
    orderbookHeightTargetRem: null,
    orderbookExpandedMinRem: 6.5,
    detailPanelMinRem: 7.25,
    watchlistMinRem: 8,
    ...partial,
  };
}

describe('planFitStackToPage', () => {
  it('returns null when stack fits', () => {
    expect(planFitStackToPage(args({ pageRem: 200 }))).toBeNull();
  });

  it('sheds ob-leftover before list-leftover', () => {
    const plan = planFitStackToPage(
      args({
        pageRem: 90,
        // used: 40+5+2+30+8+2+20+0 = 107 → overflow 17
        listLeftoverRem: 5,
        obLeftoverRem: 8,
      }),
    );
    expect(plan).not.toBeNull();
    expect(plan!.obLeftoverRem).toBe(0);
    expect(plan!.listLeftoverRem).toBe(0);
  });

  it('skips list-leftover shed when fold-parked', () => {
    const plan = planFitStackToPage(
      args({
        pageRem: 95,
        // used: 40+10+2+6.5+0+2+20+0 = 80.5 — need overflow
        listLeftoverRem: 10,
        orderbookSlotRem: 6.5,
        foldParked: true,
        // bump overflow via taller detail
        detailRem: 50,
      }),
    );
    expect(plan).not.toBeNull();
    // overflow ≈ 40+10+2+6.5+2+50-95 = 15.5; fold-parked keeps list-leftover
    expect(plan!.listLeftoverRem).toBe(10);
  });

  it('does not shed collapsed info-leftover', () => {
    const plan = planFitStackToPage(
      args({
        // used: 40+0+2+30+0+2+2.5+15 = 91.5 → overflow 11.5 on page 80
        pageRem: 80,
        detailExpanded: false,
        detailRem: 2.5,
        infoLeftoverRem: 15,
        orderBookExpanded: true,
        orderbookSlotRem: 30,
      }),
    );
    expect(plan).not.toBeNull();
    expect(plan!.infoLeftoverRem).toBe(15);
  });

  it('cuts expanded OB toward walls before list compress', () => {
    const plan = planFitStackToPage(
      args({
        pageRem: 80,
        listLeftoverRem: 0,
        obLeftoverRem: 0,
        orderbookSlotRem: 30,
        detailRem: 20,
        listCompressRem: 0,
      }),
    );
    expect(plan).not.toBeNull();
    // used 40+0+2+30+0+2+20+0 = 94 → overflow 14; cut OB 30→16 (above walls)
    expect(plan!.orderbookHeightRem).toBe(16);
    expect(plan!.noteHeightTargetRem).toBe(30);
    expect(plan!.listCompressRem).toBe(0);
  });
});

describe('planClampExpandedOrderbookHeight', () => {
  it('snaps to walls when budget is under walls floor', () => {
    const plan = planClampExpandedOrderbookHeight({
      budgetRem: 4,
      listLeftoverRem: 3,
      orderbookHeightRem: 20,
      wallsFloorRem: 6.5,
      collapsedFloorRem: 2.5,
      protectListLeftover: false,
      heightTargetRem: null,
    });
    expect(plan.orderbookHeightRem).toBe(6.5);
    expect(plan.listLeftoverRem).toBe(0.5);
    expect(plan.noteHeightTargetRem).toBe(20);
  });

  it('protects list-leftover when fold-parked', () => {
    const plan = planClampExpandedOrderbookHeight({
      budgetRem: 20,
      listLeftoverRem: 8,
      orderbookHeightRem: 20,
      wallsFloorRem: 6.5,
      collapsedFloorRem: 2.5,
      protectListLeftover: true,
      heightTargetRem: 30,
    });
    expect(plan.listLeftoverRem).toBe(8);
    expect(plan.orderbookHeightRem).toBe(12);
    expect(plan.noteHeightTargetRem).toBe(30);
  });

  it('sheds list-leftover before OB when not protected', () => {
    const plan = planClampExpandedOrderbookHeight({
      budgetRem: 20,
      listLeftoverRem: 8,
      orderbookHeightRem: 20,
      wallsFloorRem: 6.5,
      collapsedFloorRem: 2.5,
      protectListLeftover: false,
      heightTargetRem: 30,
    });
    expect(plan.listLeftoverRem).toBe(0);
    expect(plan.orderbookHeightRem).toBe(20);
    expect(plan.noteHeightTargetRem).toBeNull();
  });
});
