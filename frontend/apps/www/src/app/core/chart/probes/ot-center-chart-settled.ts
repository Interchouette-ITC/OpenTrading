// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { otConsoleWrite } from '../../logging/ot-console';
import {
  type ViewportOrientation,
  viewportOrientation,
} from '../../shell/viewport-orientation.util';

/**
 * Payload on `window.__otCenterChartSettled` after center-chart load settle
 * (two rAFs). Not whole-app / Information / OB ready — only the center stack.
 */
export type OtCenterChartSettledDetail = {
  loadId: string;
  t: number;
  /** Viewport bucket at settle (`landscape` = horizontal, `portrait` = vertical). */
  orient: ViewportOrientation;
};

type OtCenterChartSettledWindow = Window & {
  __otCenterChartSettled?: OtCenterChartSettledDetail;
};

/** Marks center-chart load settled for e2e (flag + console signal). */
export function markOtCenterChartSettled(loadId: string): void {
  const orient = viewportOrientation();
  const detail: OtCenterChartSettledDetail = {
    loadId,
    t: performance.now(),
    orient,
  };
  (window as OtCenterChartSettledWindow).__otCenterChartSettled = detail;
  otConsoleWrite({
    ns: 'ot:settle',
    topic: 'center-chart',
    ms: detail.t,
    kv: {
      loadId: detail.loadId,
      orient: detail.orient,
    },
    level: 'info',
  });
}

/** Clears the settle flag (call on new load start). */
export function clearOtCenterChartSettled(): void {
  delete (window as OtCenterChartSettledWindow).__otCenterChartSettled;
}
