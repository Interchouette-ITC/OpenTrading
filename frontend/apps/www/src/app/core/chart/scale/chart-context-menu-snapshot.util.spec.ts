// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleChartContextMenuSnapshot } from './chart-context-menu-snapshot.util';
import type { SectionScreenshotCaptureService } from '../../shell/section-screenshot-capture.service';

describe('handleChartContextMenuSnapshot', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('closes the menu and downloads when sectionId is set', async () => {
    const closeMenu = vi.fn();
    const capture = {
      downloadSectionSnapshot: vi.fn().mockResolvedValue(undefined),
    } as unknown as SectionScreenshotCaptureService;

    await handleChartContextMenuSnapshot('section-1', closeMenu, capture);

    expect(closeMenu).toHaveBeenCalledOnce();
    expect(capture.downloadSectionSnapshot).toHaveBeenCalledWith('section-1');
  });

  it('closes the menu and skips download when sectionId is null', async () => {
    const closeMenu = vi.fn();
    const capture = {
      downloadSectionSnapshot: vi.fn(),
    } as unknown as SectionScreenshotCaptureService;

    await handleChartContextMenuSnapshot(null, closeMenu, capture);

    expect(closeMenu).toHaveBeenCalledOnce();
    expect(capture.downloadSectionSnapshot).not.toHaveBeenCalled();
  });

  it('logs errors without rethrowing', async () => {
    const closeMenu = vi.fn();
    const capture = {
      downloadSectionSnapshot: vi
        .fn()
        .mockRejectedValue(new Error('capture failed')),
    } as unknown as SectionScreenshotCaptureService;
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);

    await handleChartContextMenuSnapshot('section-1', closeMenu, capture);

    expect(consoleError).toHaveBeenCalledWith(
      '[chart-snapshot] section capture failed',
      'section-1',
      expect.any(Error),
    );
  });
});
