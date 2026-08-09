// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  Directive,
  DestroyRef,
  ElementRef,
  inject,
  output,
} from '@angular/core';

const WHEEL_OPTS: AddEventListenerOptions = {
  passive: false,
  capture: true,
};

/**
 * Adds a non-passive wheel listener on the host (capture phase) so we receive
 * the event before any scrollable ancestor and preventDefault() works.
 */
@Directive({
  selector: '[appWheelCapture]',
  standalone: true,
})
export class WheelCaptureDirective {
  readonly wheelCapture = output<WheelEvent>();

  private readonly host = inject(ElementRef<HTMLElement>).nativeElement;
  private readonly destroyRef = inject(DestroyRef);

  private readonly handler = (e: WheelEvent): void => {
    e.preventDefault();
    e.stopPropagation();
    this.wheelCapture.emit(e);
  };

  /** Constructs the instance. */
  constructor() {
    this.host.addEventListener('wheel', this.handler, WHEEL_OPTS);
    this.destroyRef.onDestroy(() => {
      this.host.removeEventListener('wheel', this.handler, WHEEL_OPTS);
    });
  }
}
