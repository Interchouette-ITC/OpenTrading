// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  buildInfoLayoutDebug,
  buildObLayoutDebug,
  clearOtSidebarProbe,
  collectSidebarDump,
  installOtSidebarProbe,
  layoutLogTiming,
  roundDumpPx,
  roundDumpRem,
  type SidebarDumpHost,
  type SidebarProbeApi,
} from './sidebar-layout-debug';

function mockHost(overrides: Partial<SidebarDumpHost> = {}): SidebarDumpHost {
  return {
    pageEl: () => null,
    listLeftoverRem: () => 1.5,
    listCompressRem: () => 2,
    obLeftoverRem: () => 0.25,
    infoLeftoverRem: () => 3,
    listContentRem: () => 18,
    orderBookExpanded: () => true,
    detailExpanded: () => false,
    detailHeightRem: () => 12,
    detailSlotRem: () => 2.5,
    orderbookHeightRem: () => 20,
    orderbookSlotRem: () => 20,
    orderbookHeightTargetRem: () => 30,
    detailHeightBeforeCollapseRem: () => 14,
    lastOrientation: () => 'landscape',
    isOrderbookFoldParked: () => false,
    isOrderbookWallsFloorHeld: () => true,
    detailContentFitRem: () => 9.125,
    measureDetailContentRem: () => 9.125,
    ...overrides,
  };
}

describe('sidebar-layout-debug dump builders', () => {
  it('rounds dump px and rem', () => {
    expect(roundDumpPx(10.16)).toBe(10.2);
    expect(roundDumpRem(9.126)).toBe(9.13);
  });

  it('layoutLogTiming reports deltas from start and prev log', () => {
    expect(layoutLogTiming(1000, 900, 950)).toEqual({
      sinceDragStartMs: 100,
      sincePrevLogMs: 50,
    });
  });

  it('buildInfoLayoutDebug fills rem from host when page is null', () => {
    const info = buildInfoLayoutDebug(mockHost());
    expect(info.detailExpanded).toBe(false);
    expect(info.detailHeightRem).toBe(12);
    expect(info.infoLeftoverRem).toBe(3);
    expect(info.contentFitRem).toBe(9.13);
    expect(info.measuredContentRem).toBe(0);
    expect(info.infoTop).toBeNull();
    expect(info.collapsedStuck).toBe(false);
    expect(info.cssDetailHeight).toBeNull();
  });

  it('buildObLayoutDebug fills rem and flags from host when page is null', () => {
    const ob = buildObLayoutDebug(mockHost());
    expect(ob.orient).toBe('landscape');
    expect(ob.orderBookExpanded).toBe(true);
    expect(ob.wallsFloorHeld).toBe(true);
    expect(ob.orderbookHeightRem).toBe(20);
    expect(ob.orderbookHeightTargetRem).toBe(30);
    expect(ob.obTop).toBeNull();
    expect(ob.cssOrderbookSlot).toBeNull();
  });

  it('collectSidebarDump nests infoLayout and obLayout', () => {
    const dump = collectSidebarDump(mockHost());
    expect(dump.listLeftoverRem).toBe(1.5);
    expect(dump.orderBookExpanded).toBe(true);
    expect(dump.detailExpanded).toBe(false);
    expect(dump.cssVars).toBeNull();
    expect(dump.infoLayout.infoLeftoverRem).toBe(3);
    expect(dump.obLayout.orderbookHeightTargetRem).toBe(30);
  });

  it('installOtSidebarProbe / clearOtSidebarProbe plug window.__otSidebar', () => {
    const target: { __otSidebar?: SidebarProbeApi } = {};
    installOtSidebarProbe(
      {
        dump: () => '{"ok":true}',
        help: () => 'help',
        log: () => undefined,
        logOb: () => undefined,
      },
      target,
    );
    expect(target.__otSidebar?.dump()).toBe('{"ok":true}');
    expect(target.__otSidebar?.help()).toBe('help');
    clearOtSidebarProbe(target);
    expect(target.__otSidebar).toBeUndefined();
  });
});
