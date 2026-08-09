// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject } from '@angular/core';
import { LocalStorageService } from './local-storage.service';
import {
  ALERT_RECENT_MIN_HEIGHT_REM,
  DEFAULT_ALERT_RECENT_HEIGHT_REM,
  DEFAULT_ALERT_RECENT_WIDGET_ID,
  DEFAULT_DETAIL_PANEL_HEIGHT_REM,
  DEFAULT_DETAIL_WIDGET_ID,
  DEFAULT_ORDERBOOK_WIDGET_ID,
  DEFAULT_WIDGETBAR_WIDTH_PX,
  DETAIL_PANEL_MIN_HEIGHT_REM,
  LAYOUT_REM_BASE_PX,
  ORDERBOOK_COLLAPSED_HEIGHT_REM,
} from '../constants/first-load.defaults';
import {
  OB_LAYOUT_DEBUG_STORAGE_KEY,
  WIDGETBAR_LAYOUT_STORAGE_KEY,
} from '../constants/storage-keys';
import { otConsoleWrite } from '../logging/ot-console';
import {
  type ViewportOrientation,
  viewportOrientation,
} from './viewport-orientation.util';

/** Minimum sidebar width in rem. */
export const SIDEBAR_WIDTH_MIN_REM = 15.625;
/** Maximum sidebar width in rem. */
export const SIDEBAR_WIDTH_MAX_REM = 37.5;
/** Default sidebar width in rem. */
export const SIDEBAR_WIDTH_DEFAULT_REM = 20;

const DETAIL_WIDGET_ID = DEFAULT_DETAIL_WIDGET_ID;
const ORDERBOOK_WIDGET_ID = DEFAULT_ORDERBOOK_WIDGET_ID;
const ALERT_RECENT_WIDGET_ID = DEFAULT_ALERT_RECENT_WIDGET_ID;

/** Persisted Information panel height and info-leftover rem. */
export interface DetailWidgetLayout {
  id: string;
  /** Rem under collapsed Information (parks collapse / drag position). */
  infoLeftoverRem?: number;
  heightRem?: number;
}

/** Persisted order-book height and leftover / list-compress rem. */
export interface OrderbookWidgetLayout {
  id: string;
  heightRem?: number;
  /** Rem under the list (moves order book down). */
  listLeftoverRem?: number;
  /** Shrinks list toward its floor (moves order book up). */
  listCompressRem?: number;
  /** Rem under order book, above Information handle. */
  obLeftoverRem?: number;
}

/** Persisted alerts recent-firings panel height. */
export interface AlertRecentWidgetLayout {
  id: string;
  heightRem?: number;
}

/** Active widgetbar tab. */
export type WidgetbarActiveTab = 'base' | 'alerts';

/** Flat localStorage payload for one orientation bucket. */
export interface WidgetbarLayoutData {
  settings?: {
    width?: number;
    collapsed?: boolean;
    activeTab?: string;
  };
  widgets?: {
    detail?: DetailWidgetLayout[];
    orderbook?: OrderbookWidgetLayout[];
    alertRecent?: AlertRecentWidgetLayout[];
  };
}

/** Root localStorage shape: one bucket per viewport orientation. */
export interface OrientedWidgetbarLayoutRoot {
  landscape?: WidgetbarLayoutData;
  portrait?: WidgetbarLayoutData;
}

/** Rem snapshot used when flipping orientation buckets. */
export interface WidgetbarLayoutSnapshot {
  detailHeightRem: number;
  infoLeftoverRem: number;
  orderbookHeightRem: number;
  listLeftoverRem: number;
  listCompressRem: number;
  obLeftoverRem: number;
  sidebarWidthRem?: number;
  sidebarCollapsed?: boolean;
  activeTab?: WidgetbarActiveTab;
  alertRecentHeightRem?: number;
}

/** Reads and writes widgetbar width, collapse, tab, and panel heights in localStorage. */
@Injectable({
  providedIn: 'root',
})
export class WidgetbarLayoutService {
  readonly minRem = SIDEBAR_WIDTH_MIN_REM;
  readonly maxRem = SIDEBAR_WIDTH_MAX_REM;
  readonly defaultRem = SIDEBAR_WIDTH_DEFAULT_REM;

  private readonly storage = inject(LocalStorageService);

  /** Seeds default layout for the current orientation when the key is absent. */
  constructor() {
    this.ensureDefaultsIfNeeded();
  }

  /** Current viewport orientation for bucket R/W. */
  currentOrientation(): ViewportOrientation {
    return viewportOrientation();
  }

  /** Persists a full rem snapshot into an orientation bucket. */
  saveSnapshot(
    snapshot: WidgetbarLayoutSnapshot,
    orient: ViewportOrientation = this.currentOrientation(),
  ): void {
    const bucket = this.defaultBucket();
    const widthRem = snapshot.sidebarWidthRem ?? this.defaultRem;
    const widthPx = Math.round(
      Math.min(this.maxRem, Math.max(this.minRem, widthRem)) *
        LAYOUT_REM_BASE_PX,
    );
    bucket.settings = {
      width: widthPx,
      collapsed: snapshot.sidebarCollapsed ?? false,
      activeTab: snapshot.activeTab ?? 'base',
    };
    bucket.widgets = {
      detail: [
        {
          id: DETAIL_WIDGET_ID,
          heightRem: this.clampDetailHeightRem(snapshot.detailHeightRem),
          infoLeftoverRem: Math.max(0, snapshot.infoLeftoverRem),
        },
      ],
      orderbook: [
        {
          id: ORDERBOOK_WIDGET_ID,
          heightRem: this.clampOrderbookHeightRem(snapshot.orderbookHeightRem),
          listLeftoverRem: Math.max(0, snapshot.listLeftoverRem),
          listCompressRem: Math.max(0, snapshot.listCompressRem),
          obLeftoverRem: Math.max(0, snapshot.obLeftoverRem),
        },
      ],
      alertRecent: [
        {
          id: ALERT_RECENT_WIDGET_ID,
          heightRem: this.clampAlertRecentHeightRem(
            snapshot.alertRecentHeightRem ?? DEFAULT_ALERT_RECENT_HEIGHT_REM,
          ),
        },
      ],
    };
    this.writeBucket(orient, bucket);
    this.logObLayout('bucket-write', {
      orient,
      detailRem: snapshot.detailHeightRem,
      obRem: snapshot.orderbookHeightRem,
      listLeftover: snapshot.listLeftoverRem,
      compress: snapshot.listCompressRem,
      obLeftover: snapshot.obLeftoverRem,
    });
  }

  /**
   * Loads a rem snapshot from an orientation bucket (defaults when missing).
   * Pass `log: true` for flip/hydrate diagnostics.
   */
  loadSnapshot(
    orient: ViewportOrientation = this.currentOrientation(),
    options: { log?: boolean } = {},
  ): WidgetbarLayoutSnapshot {
    const snap = this.peekSnapshot(orient);
    if (options.log) {
      this.logObLayout('bucket-read', {
        orient,
        detailRem: snap.detailHeightRem,
        obRem: snap.orderbookHeightRem,
        listLeftover: snap.listLeftoverRem,
        compress: snap.listCompressRem,
        obLeftover: snap.obLeftoverRem,
      });
    }
    return snap;
  }

  /** Sidebar width in rem, clamped to min/max. */
  getSidebarWidthRem(): number {
    return this.peekSnapshot().sidebarWidthRem ?? this.defaultRem;
  }

  /** Persists sidebar width (rem → px). */
  saveSidebarWidthRem(valueRem: number): void {
    const snap = this.peekSnapshot();
    this.saveSnapshot({ ...snap, sidebarWidthRem: valueRem });
  }

  /** True when the sidebar is stored as collapsed. */
  getSidebarCollapsed(): boolean {
    return Boolean(this.peekSnapshot().sidebarCollapsed);
  }

  /** Persists sidebar collapsed flag. */
  saveSidebarCollapsed(collapsed: boolean): void {
    const snap = this.peekSnapshot();
    this.saveSnapshot({ ...snap, sidebarCollapsed: collapsed });
  }

  /** Active widgetbar tab (`base` or `alerts`). */
  getActiveTab(): WidgetbarActiveTab {
    return this.peekSnapshot().activeTab ?? 'base';
  }

  /** Persists the active widgetbar tab. */
  saveActiveTab(activeTab: WidgetbarActiveTab): void {
    const snap = this.peekSnapshot();
    this.saveSnapshot({ ...snap, activeTab });
  }

  /** Detail height rem from storage. */
  getDetailHeightRem(): number {
    return this.peekSnapshot().detailHeightRem;
  }

  /** Order-book height rem from storage. */
  getOrderbookHeightRem(): number {
    return this.peekSnapshot().orderbookHeightRem;
  }

  /** Order-book listLeftoverRem from storage. */
  getOrderbookListLeftoverRem(): number {
    return this.peekSnapshot().listLeftoverRem;
  }

  /** Order-book listCompressRem from storage. */
  getOrderbookListCompressRem(): number {
    return this.peekSnapshot().listCompressRem;
  }

  /** Order-book obLeftoverRem from storage. */
  getOrderbookObLeftoverRem(): number {
    return this.peekSnapshot().obLeftoverRem;
  }

  /** Alert-recent height rem from storage. */
  getAlertRecentHeightRem(): number {
    return (
      this.peekSnapshot().alertRecentHeightRem ??
      DEFAULT_ALERT_RECENT_HEIGHT_REM
    );
  }

  /** Writes order-book height rem to storage. */
  saveOrderbookHeightRem(heightRem: number): void {
    const snap = this.peekSnapshot();
    this.saveSnapshot({
      ...snap,
      orderbookHeightRem: this.clampOrderbookHeightRem(heightRem),
    });
  }

  /** Writes order-book list-leftover / compress / ob-leftover rem to storage. */
  saveOrderbookListOffsetRem(
    listLeftoverRem: number,
    compressRem: number,
    obLeftoverRem = 0,
  ): void {
    const snap = this.peekSnapshot();
    this.saveSnapshot({
      ...snap,
      listLeftoverRem: Math.max(0, listLeftoverRem),
      listCompressRem: Math.max(0, compressRem),
      obLeftoverRem: Math.max(0, obLeftoverRem),
    });
  }

  /** Writes alert-recent height rem to storage. */
  saveAlertRecentHeightRem(heightRem: number): void {
    const snap = this.peekSnapshot();
    this.saveSnapshot({
      ...snap,
      alertRecentHeightRem: this.clampAlertRecentHeightRem(heightRem),
    });
  }

  /** Detail infoLeftoverRem from storage (collapsed Information park). */
  getInfoLeftoverRem(): number {
    return this.peekSnapshot().infoLeftoverRem;
  }

  /** Writes detail height rem to storage (keeps infoLeftoverRem). */
  saveDetailHeightRem(heightRem: number): void {
    const snap = this.peekSnapshot();
    this.saveSnapshot({
      ...snap,
      detailHeightRem: this.clampDetailHeightRem(heightRem),
    });
  }

  /** Writes detail info-leftover rem to storage (keeps heightRem). */
  saveInfoLeftoverRem(infoLeftoverRem: number): void {
    const snap = this.peekSnapshot();
    this.saveSnapshot({
      ...snap,
      infoLeftoverRem: Math.max(0, infoLeftoverRem),
    });
  }

  private peekSnapshot(
    orient: ViewportOrientation = this.currentOrientation(),
  ): WidgetbarLayoutSnapshot {
    const bucket = this.readBucket(orient);
    const widthPx = bucket.settings?.width;
    const widthRem =
      typeof widthPx === 'number' && Number.isFinite(widthPx)
        ? Math.min(
            this.maxRem,
            Math.max(this.minRem, widthPx / LAYOUT_REM_BASE_PX),
          )
        : this.defaultRem;
    const tab = bucket.settings?.activeTab;
    return {
      detailHeightRem: this.clampDetailHeightRem(
        this.heightFromDetailEntry(this.detailEntryFrom(bucket)),
      ),
      infoLeftoverRem: this.infoLeftoverFromDetailEntry(
        this.detailEntryFrom(bucket),
      ),
      orderbookHeightRem: this.clampOrderbookHeightRem(
        this.heightFromOrderbookEntry(this.orderbookEntryFrom(bucket)),
      ),
      listLeftoverRem: this.listLeftoverFromOrderbookEntry(
        this.orderbookEntryFrom(bucket),
      ),
      listCompressRem: this.compressFromOrderbookEntry(
        this.orderbookEntryFrom(bucket),
      ),
      obLeftoverRem: this.obLeftoverFromOrderbookEntry(
        this.orderbookEntryFrom(bucket),
      ),
      sidebarWidthRem: widthRem,
      sidebarCollapsed: Boolean(bucket.settings?.collapsed),
      activeTab: tab === 'alerts' ? 'alerts' : 'base',
      alertRecentHeightRem: this.clampAlertRecentHeightRem(
        this.heightFromAlertEntry(this.alertEntryFrom(bucket)),
      ),
    };
  }

  /** Seeds current-orientation defaults when the storage key is missing. */
  private ensureDefaultsIfNeeded(): void {
    if (typeof localStorage === 'undefined') return;
    if (localStorage.getItem(WIDGETBAR_LAYOUT_STORAGE_KEY) !== null) return;
    this.writeBucket(this.currentOrientation(), this.defaultBucket());
  }

  private defaultBucket(): WidgetbarLayoutData {
    return {
      settings: { width: DEFAULT_WIDGETBAR_WIDTH_PX },
      widgets: {
        detail: [
          { id: DETAIL_WIDGET_ID, heightRem: DEFAULT_DETAIL_PANEL_HEIGHT_REM },
        ],
        orderbook: [
          {
            id: ORDERBOOK_WIDGET_ID,
            heightRem: ORDERBOOK_COLLAPSED_HEIGHT_REM,
          },
        ],
        alertRecent: [
          {
            id: ALERT_RECENT_WIDGET_ID,
            heightRem: DEFAULT_ALERT_RECENT_HEIGHT_REM,
          },
        ],
      },
    };
  }

  /**
   * Reads the oriented root. Non-oriented shapes are ignored
   * (clean base → empty root).
   */
  private readRoot(): OrientedWidgetbarLayoutRoot {
    const raw = this.storage.get<unknown>(WIDGETBAR_LAYOUT_STORAGE_KEY, {});
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return {};
    }
    const obj = raw as Record<string, unknown>;
    if (this.isOrientedRoot(obj)) {
      return {
        landscape: this.asBucket(obj['landscape']),
        portrait: this.asBucket(obj['portrait']),
      };
    }
    return {};
  }

  private isOrientedRoot(obj: Record<string, unknown>): boolean {
    return (
      Object.prototype.hasOwnProperty.call(obj, 'landscape') ||
      Object.prototype.hasOwnProperty.call(obj, 'portrait')
    );
  }

  private asBucket(value: unknown): WidgetbarLayoutData | undefined {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return undefined;
    }
    return value as WidgetbarLayoutData;
  }

  private readBucket(orient: ViewportOrientation): WidgetbarLayoutData {
    const root = this.readRoot();
    return root[orient] ?? this.defaultBucket();
  }

  private writeBucket(
    orient: ViewportOrientation,
    bucket: WidgetbarLayoutData,
  ): void {
    const root = this.readRoot();
    const next: OrientedWidgetbarLayoutRoot = {
      ...root,
      [orient]: bucket,
    };
    this.storage.set(WIDGETBAR_LAYOUT_STORAGE_KEY, next);
  }

  private detailEntryFrom(
    bucket: WidgetbarLayoutData,
  ): DetailWidgetLayout | undefined {
    const list = bucket.widgets?.detail;
    if (!Array.isArray(list)) return undefined;
    return list.find((e) => e.id?.startsWith('detail.'));
  }

  private orderbookEntryFrom(
    bucket: WidgetbarLayoutData,
  ): OrderbookWidgetLayout | undefined {
    const list = bucket.widgets?.orderbook;
    if (!Array.isArray(list)) return undefined;
    return list.find(
      (e) => e.id === ORDERBOOK_WIDGET_ID || e.id?.startsWith('orderbook.'),
    );
  }

  private alertEntryFrom(
    bucket: WidgetbarLayoutData,
  ): AlertRecentWidgetLayout | undefined {
    const list = bucket.widgets?.alertRecent;
    if (!Array.isArray(list)) return undefined;
    return list.find((e) => e.id?.startsWith('alertRecent.'));
  }

  private heightFromDetailEntry(entry: DetailWidgetLayout | undefined): number {
    if (
      typeof entry?.heightRem === 'number' &&
      Number.isFinite(entry.heightRem)
    ) {
      return entry.heightRem;
    }
    return DEFAULT_DETAIL_PANEL_HEIGHT_REM;
  }

  private infoLeftoverFromDetailEntry(
    entry: DetailWidgetLayout | undefined,
  ): number {
    const v = entry?.infoLeftoverRem;
    return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
  }

  private heightFromOrderbookEntry(
    entry: OrderbookWidgetLayout | undefined,
  ): number {
    if (
      typeof entry?.heightRem === 'number' &&
      Number.isFinite(entry.heightRem)
    ) {
      return entry.heightRem;
    }
    return ORDERBOOK_COLLAPSED_HEIGHT_REM;
  }

  private listLeftoverFromOrderbookEntry(
    entry: OrderbookWidgetLayout | undefined,
  ): number {
    const v = entry?.listLeftoverRem;
    return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
  }

  private compressFromOrderbookEntry(
    entry: OrderbookWidgetLayout | undefined,
  ): number {
    const v = entry?.listCompressRem;
    return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
  }

  private obLeftoverFromOrderbookEntry(
    entry: OrderbookWidgetLayout | undefined,
  ): number {
    const v = entry?.obLeftoverRem;
    return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
  }

  private heightFromAlertEntry(
    entry: AlertRecentWidgetLayout | undefined,
  ): number {
    if (
      typeof entry?.heightRem === 'number' &&
      Number.isFinite(entry.heightRem)
    ) {
      return entry.heightRem;
    }
    return DEFAULT_ALERT_RECENT_HEIGHT_REM;
  }

  private clampDetailHeightRem(heightRem: number): number {
    return Math.max(DETAIL_PANEL_MIN_HEIGHT_REM, heightRem);
  }

  private clampOrderbookHeightRem(heightRem: number): number {
    return Math.max(ORDERBOOK_COLLAPSED_HEIGHT_REM, heightRem);
  }

  private clampAlertRecentHeightRem(heightRem: number): number {
    return Math.max(ALERT_RECENT_MIN_HEIGHT_REM, heightRem);
  }

  private isObLayoutDebugEnabled(): boolean {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(OB_LAYOUT_DEBUG_STORAGE_KEY) === '1';
  }

  private logObLayout(topic: string, kv: Record<string, unknown>): void {
    if (!this.isObLayoutDebugEnabled()) return;
    otConsoleWrite({ ns: 'ot:ob-layout', topic, kv });
  }
}
