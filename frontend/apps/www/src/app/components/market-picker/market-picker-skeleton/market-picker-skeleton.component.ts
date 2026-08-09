// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { CommonModule } from '@angular/common';

/** MarketPickerSkeletonComponent — public API. */
@Component({
  selector: 'app-market-picker-skeleton',
  imports: [CommonModule],
  templateUrl: './market-picker-skeleton.component.html',
  styleUrl: './market-picker-skeleton.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketPickerSkeletonComponent {
  readonly rows = input(5);

  protected readonly rowIndexes = computed(() =>
    Array.from({ length: this.rows() }, (_, index) => index),
  );
}
