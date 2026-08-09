// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  Directive,
  ElementRef,
  inject,
  OnDestroy,
  OnInit,
} from '@angular/core';

/**
 * Listens to wheel on the host with passive: false and scrolls horizontally;
 * vertical wheel scrolls the element left/right and preventDefault stops page scroll.
 */
@Directive({
  selector: '[appHorizontalWheelScroll]',
  standalone: true,
})
export class HorizontalWheelScrollDirective implements OnInit, OnDestroy {
  private readonly elRef = inject(ElementRef<HTMLElement>);
  private boundHandler: ((ev: WheelEvent) => void) | null = null;

  /** Lifecycle: ngOnInit. */
  ngOnInit(): void {
    const el = this.elRef.nativeElement;
    this.boundHandler = (ev: WheelEvent) => this.onWheel(ev);
    el.addEventListener('wheel', this.boundHandler, { passive: false });
  }

  /** Lifecycle: ngOnDestroy. */
  ngOnDestroy(): void {
    const el = this.elRef.nativeElement;
    if (this.boundHandler) {
      el.removeEventListener('wheel', this.boundHandler);
      this.boundHandler = null;
    }
  }

  private onWheel(ev: WheelEvent): void {
    const el = this.elRef.nativeElement;
    const canScrollLeft = el.scrollLeft > 0;
    const canScrollRight = el.scrollLeft < el.scrollWidth - el.clientWidth - 1;
    if (!canScrollLeft && !canScrollRight) return;
    const delta = ev.deltaY !== 0 ? ev.deltaY : ev.deltaX;
    if (delta === 0) return;
    ev.preventDefault();
    el.scrollLeft += delta;
  }
}
