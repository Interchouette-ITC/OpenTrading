// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Component, ChangeDetectionStrategy, input } from '@angular/core';
import type { PriceSegment } from '../../core/chart/indicators/price-segments.util';

/**
 * Renders price segments with up/down coloring. Use with getPriceSegments()
 * so watchlist, detail price, and detail bid/ask share one rendering path.
 */
@Component({
  selector: 'app-price-segments',
  standalone: true,
  imports: [],
  template: `@for (seg of segments(); track $index) {
    <span
      [class.price-segments__part--up]="seg.changed && seg.direction === 'up'"
      [class.price-segments__part--down]="
        seg.changed && seg.direction === 'down'
      "
      >{{ seg.text }}</span
    >
  }`,
  styles: `
    .price-segments__part--up {
      color: var(--app-up);
    }
    .price-segments__part--down {
      color: var(--app-down);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PriceSegmentsComponent {
  readonly segments = input.required<PriceSegment[]>();
}
