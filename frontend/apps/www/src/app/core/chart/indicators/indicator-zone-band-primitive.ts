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
import { INDICATOR_ZONE_PURPLE } from '../../constants/colors';

export interface IndicatorZoneBandConfig {
  zoneLow: number;
  zoneHigh: number;
  fillColor?: string;
}

/** Draws a full-pane-width horizontal band between two price levels. */
export class IndicatorZoneBandPrimitive implements ISeriesPrimitive {
  private config: IndicatorZoneBandConfig | null = null;
  private series: ISeriesApi<'Line'> | null = null;
  private requestUpdateFn: (() => void) | null = null;

  private readonly paneRenderer: IPrimitivePaneRenderer = {
    drawBackground: (target) => this.drawBand(target),
    draw: () => {
      // Band is painted in drawBackground only.
    },
  };

  private readonly paneView: IPrimitivePaneView = {
    zOrder: () => 'bottom',
    renderer: () => (this.config ? this.paneRenderer : null),
  };

  /** Sets config. */
  setConfig(config: IndicatorZoneBandConfig | null): void {
    this.config = config;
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
    this.series = param.series as ISeriesApi<'Line'>;
    this.requestUpdateFn = param.requestUpdate;
  }

  /** Detaches ed. */
  detached(): void {
    this.series = null;
    this.requestUpdateFn = null;
  }

  private drawBand(target: CanvasRenderingTarget2D): void {
    const config = this.config;
    const series = this.series;
    if (!config || !series) {
      return;
    }
    const yHigh = series.priceToCoordinate(config.zoneHigh);
    const yLow = series.priceToCoordinate(config.zoneLow);
    if (yHigh == null || yLow == null) {
      return;
    }
    target.useMediaCoordinateSpace(({ context, mediaSize }) => {
      const top = Math.min(yHigh, yLow);
      const height = Math.abs(yLow - yHigh);
      if (height <= 0) {
        return;
      }
      context.fillStyle = config.fillColor ?? INDICATOR_ZONE_PURPLE;
      context.fillRect(0, top, mediaSize.width, height);
    });
  }
}

/** Attaches a full-width zone band primitive to a line series. */
export function attachIndicatorZoneBand(
  lineSeries: ISeriesApi<'Line'>,
  zoneLow: number,
  zoneHigh: number,
): IndicatorZoneBandPrimitive {
  const primitive = new IndicatorZoneBandPrimitive();
  primitive.setConfig({ zoneLow, zoneHigh });
  lineSeries.attachPrimitive(primitive);
  return primitive;
}
