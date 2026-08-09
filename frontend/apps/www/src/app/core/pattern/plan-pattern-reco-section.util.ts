// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { CenterSectionsLayoutService } from '../shell/center-sections-layout.service';
import type { ScreenshotService } from '../shell/screenshot.service';
import { chartContainerHasLayout } from '../chart/load/chart-container-ready.util';
import { PRICE_CHART_CONTAINER_SELECTOR } from '../constants/chart.constants';

/** True when the Plan + Pattern reco section is in layout and mounted in the main chart DOM. */
export function isPlanPatternRecoSectionInViewLocally(
  layoutService: CenterSectionsLayoutService,
  screenshotService: ScreenshotService,
): boolean {
  const sectionId = layoutService.patternRecoSectionId();
  if (!sectionId) return false;
  const sectionEl = screenshotService.getSectionElement(sectionId);
  if (!sectionEl) return false;
  const chartContainer = sectionEl.querySelector(
    PRICE_CHART_CONTAINER_SELECTOR,
  );
  return (
    chartContainer instanceof HTMLElement &&
    chartContainerHasLayout(chartContainer)
  );
}
