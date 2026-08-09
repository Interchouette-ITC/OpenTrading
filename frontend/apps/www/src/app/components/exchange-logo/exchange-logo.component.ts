// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { exchangeLogoSrc } from '../../core/constants/exchange-logos.constants';

/** Exchange brand mark image with two-letter fallback. */
@Component({
  selector: 'app-exchange-logo',
  imports: [CommonModule],
  templateUrl: './exchange-logo.component.html',
  styleUrl: './exchange-logo.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'exchange-logo-host',
  },
})
export class ExchangeLogoComponent {
  readonly exchangeId = input.required<number>();
  readonly exchangeName = input<string>('');
  readonly size = input<'xs' | 'sm' | 'md'>('sm');
  readonly showLabel = input(false);

  protected readonly imgFailed = signal(false);

  /** Resets image failure when the exchange id changes. */
  constructor() {
    effect(() => {
      this.exchangeId();
      this.imgFailed.set(false);
    });
  }

  protected readonly logoSrc = computed(() =>
    exchangeLogoSrc(this.exchangeId()),
  );

  protected readonly showImg = computed(
    () => !!this.logoSrc() && !this.imgFailed(),
  );

  protected readonly fallbackLabel = computed(() => {
    const name = (this.exchangeName() || '').trim();
    if (!name) return '??';
    return name.slice(0, 2).toUpperCase();
  });

  protected readonly ariaLabel = computed(() => {
    const name = (this.exchangeName() || '').trim();
    return name ? `${name} exchange` : 'Exchange';
  });

  protected onImgError(): void {
    this.imgFailed.set(true);
  }
}
