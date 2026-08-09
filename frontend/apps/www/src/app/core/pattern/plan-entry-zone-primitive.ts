// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { CanvasRenderingTarget2D } from 'fancy-canvas';
import type {
  ISeriesApi,
  ISeriesPrimitive,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  SeriesAttachedParameter,
} from 'lightweight-charts';
import { PLAN_ENTRY_ZONE_FILL } from '../constants/colors';
import type { PlanEntryZone } from './trading-plan-price.util';

/** Draws a full-width horizontal band between two plan entry prices. */
export class PlanEntryZonePrimitive implements ISeriesPrimitive {
  private zone: PlanEntryZone | null = null;
  private series: ISeriesApi<'Candlestick'> | null = null;
  private requestUpdateFn: (() => void) | null = null;

  private readonly paneRenderer: IPrimitivePaneRenderer = {
    drawBackground: (target) => this.drawBand(target),
    draw: () => {
      // Band is painted in drawBackground only.
    },
  };

  private readonly paneView: IPrimitivePaneView = {
    zOrder: () => 'bottom',
    renderer: () => (this.zone ? this.paneRenderer : null),
  };

  /** Sets zone. */
  setZone(zone: PlanEntryZone | null): void {
    this.zone = zone;
    this.requestUpdateFn?.();
  }

  /** Pane views. */
  paneViews(): readonly IPrimitivePaneView[] {
    return [this.paneView];
  }

  /** Updates all views. */
  updateAllViews(): void {
    // Coordinates refresh on the next chart paint.
  }

  /** Attaches ed. */
  attached(param: SeriesAttachedParameter): void {
    this.series = param.series as ISeriesApi<'Candlestick'>;
    this.requestUpdateFn = param.requestUpdate;
  }

  /** Detaches ed. */
  detached(): void {
    this.series = null;
    this.requestUpdateFn = null;
  }

  private drawBand(target: CanvasRenderingTarget2D): void {
    const zone = this.zone;
    const series = this.series;
    if (!zone || !series) {
      return;
    }
    const yHigh = series.priceToCoordinate(zone.high);
    const yLow = series.priceToCoordinate(zone.low);
    if (yHigh == null || yLow == null) {
      return;
    }
    target.useMediaCoordinateSpace(({ context, mediaSize }) => {
      const top = Math.min(yHigh, yLow);
      const height = Math.abs(yLow - yHigh);
      if (height <= 0) {
        return;
      }
      context.fillStyle = PLAN_ENTRY_ZONE_FILL;
      context.fillRect(0, top, mediaSize.width, height);
    });
  }
}
