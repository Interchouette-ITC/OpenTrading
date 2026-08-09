// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  MARKET_PICKER_OTHER_QUOTES,
  MARKET_PICKER_PRIMARY_QUOTES,
  QuoteCurrency,
} from '../../../core/constants/market-picker.constants';

/** MarketPickerQuotePillsComponent — public API. */
@Component({
  selector: 'app-market-picker-quote-pills',
  imports: [CommonModule],
  templateUrl: './market-picker-quote-pills.component.html',
  styleUrl: './market-picker-quote-pills.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketPickerQuotePillsComponent {
  readonly selectedQuote = input<QuoteCurrency | null>(null);
  readonly showAllOption = input(true);
  /** When set, only these quotes are shown (no Others popover). */
  readonly quoteOptions = input<readonly QuoteCurrency[] | null>(null);

  readonly quoteChange = output<QuoteCurrency | null>();

  protected readonly primaryQuotes = MARKET_PICKER_PRIMARY_QUOTES;
  protected readonly otherQuotes = MARKET_PICKER_OTHER_QUOTES;
  protected readonly showOthers = signal(false);

  protected visibleQuotes(): readonly QuoteCurrency[] {
    return this.quoteOptions() ?? this.primaryQuotes;
  }

  protected showOthersPopover(): boolean {
    return this.quoteOptions() === null;
  }

  protected isActive(quote: QuoteCurrency | null): boolean {
    return this.selectedQuote() === quote;
  }

  protected onSelect(quote: QuoteCurrency | null): void {
    this.showOthers.set(false);
    this.quoteChange.emit(quote);
  }

  protected onToggleOthers(): void {
    this.showOthers.update((open) => !open);
  }

  protected onSelectOther(quote: QuoteCurrency): void {
    this.showOthers.set(false);
    this.quoteChange.emit(quote);
  }

  protected isOtherQuoteActive(): boolean {
    const selected = this.selectedQuote();
    if (!selected) return false;
    return this.otherQuotes.includes(selected);
  }
}
