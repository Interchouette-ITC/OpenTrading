// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { Provider } from '@angular/core';
import { IndicatorPaneController } from './indicator-pane-controller';
import {
  INDICATOR_PANE_RECIPE,
  type IndicatorPaneRecipe,
} from './indicator-pane-recipe';

/** Provides recipe + controller for one indicator chart component. */
export function provideIndicatorPane<TRefs, TPoint>(
  recipe: IndicatorPaneRecipe<TRefs, TPoint>,
): Provider[] {
  return [
    { provide: INDICATOR_PANE_RECIPE, useValue: recipe },
    IndicatorPaneController,
  ];
}
