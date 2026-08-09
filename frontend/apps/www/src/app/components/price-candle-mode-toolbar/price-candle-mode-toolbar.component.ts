// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  Component,
  input,
  output,
  ChangeDetectionStrategy,
} from '@angular/core';
import {
  PRICE_CANDLE_MODE_LABELS,
  PRICE_CANDLE_MODES,
  PriceCandleMode,
} from '../../core/types/center-chart.types';

export interface PriceCandleModeOption {
  value: PriceCandleMode;
  label: string;
}

/** PriceCandleModeToolbarComponent — public API. */
@Component({
  selector: 'app-price-candle-mode-toolbar',
  standalone: true,
  templateUrl: './price-candle-mode-toolbar.component.html',
  styleUrl: './price-candle-mode-toolbar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PriceCandleModeToolbarComponent {
  readonly mode = input.required<PriceCandleMode>();
  readonly modeChange = output<PriceCandleMode>();
  protected readonly PriceCandleMode = PriceCandleMode;

  /** Toolbar modes excluding Renko (chart paint does not offer it). */
  readonly options: PriceCandleModeOption[] = PRICE_CANDLE_MODES.filter(
    (value) => value !== PriceCandleMode.Renko,
  ).map((value) => ({
    value,
    label: PRICE_CANDLE_MODE_LABELS[value],
  }));

  /** Emits `modeChange` when the chosen option differs from the current mode. */
  select(option: PriceCandleModeOption): void {
    if (option.value === this.mode()) return;
    this.modeChange.emit(option.value);
  }
}
