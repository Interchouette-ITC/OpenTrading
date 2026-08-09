// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { SectionScreenshotCaptureService } from '../../shell/section-screenshot-capture.service';

/** Captures the section and downloads a PNG after closing the chart context menu. */
export async function handleChartContextMenuSnapshot(
  sectionId: string | null,
  closeMenu: () => void,
  capture: SectionScreenshotCaptureService,
): Promise<void> {
  closeMenu();
  if (sectionId == null) {
    return;
  }
  try {
    await capture.downloadSectionSnapshot(sectionId);
  } catch (err) {
    console.error('[chart-snapshot] section capture failed', sectionId, err);
  }
}
