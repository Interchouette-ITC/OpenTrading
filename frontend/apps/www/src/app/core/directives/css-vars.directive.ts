// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Directive, ElementRef, Input, inject } from '@angular/core';

type CssCustomPropertyValue = string | number | null | undefined;
type CssCustomPropertyMap = Record<`--${string}`, CssCustomPropertyValue>;

/** Applies CSS custom properties on the host element. */
@Directive({
  selector: '[appCssVars]',
  standalone: true,
})
export class CssVarsDirective {
  private readonly el = inject(ElementRef<HTMLElement>);

  /** Vars. */
  @Input({ alias: 'appCssVars', required: true })
  set vars(value: CssCustomPropertyMap) {
    const style = this.el.nativeElement.style;
    for (const [name, raw] of Object.entries(value)) {
      if (raw == null) {
        style.removeProperty(name);
      } else {
        style.setProperty(name, String(raw));
      }
    }
  }
}
