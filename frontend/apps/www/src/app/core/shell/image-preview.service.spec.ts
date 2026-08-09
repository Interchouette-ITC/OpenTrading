// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import {
  ImagePreviewService,
  type ImagePreviewItem,
} from './image-preview.service';

describe('ImagePreviewService', () => {
  it('opens carousel at explicit startIndex when display urls differ', () => {
    const service = TestBed.inject(ImagePreviewService);
    const live: ImagePreviewItem = {
      url: 'data:image/png;base64,live',
      label: 'Live',
      downloadDataUrl: 'data:image/png;base64,live',
    };
    const rich: ImagePreviewItem = {
      url: 'blob:display-rich',
      label: 'Rich',
      downloadDataUrl: 'data:image/svg+xml;base64,rich',
    };
    const list = [live, rich];

    service.open(rich, list, { startIndex: 1 });

    expect(service.currentIndex()).toBe(1);
    expect(service.images()).toHaveLength(2);
  });

  it('matches carousel item by downloadDataUrl when url differs', () => {
    const service = TestBed.inject(ImagePreviewService);
    const live: ImagePreviewItem = {
      url: 'data:image/png;base64,live',
      label: 'Live',
      downloadDataUrl: 'data:image/png;base64,live',
    };
    const rich: ImagePreviewItem = {
      url: 'blob:other',
      label: 'Rich',
      downloadDataUrl: 'data:image/svg+xml;base64,rich',
    };
    const clicked: ImagePreviewItem = {
      url: 'blob:another',
      label: 'Rich',
      downloadDataUrl: 'data:image/svg+xml;base64,rich',
    };

    service.open(clicked, [live, rich]);

    expect(service.currentIndex()).toBe(1);
  });
});
