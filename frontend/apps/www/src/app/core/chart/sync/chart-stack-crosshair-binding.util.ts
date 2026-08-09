// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { IChartApi } from 'lightweight-charts';
import { resolveStackCrosshairXFromClient } from './chart-stack-crosshair.util';

export const STACK_CROSSHAIR_HIDDEN_CLASS =
  'center-sections__crosshair--hidden';

export interface StackCrosshairDomState {
  lastAppliedX: number | null;
}

export interface StackCrosshairPaneRefs {
  paneId: string | null;
  stackContainer: HTMLElement | null;
  chartContainer: HTMLElement | null;
  chart: IChartApi | null;
}

/** Applies crosshair overlay position directly on the DOM element. */
export function applyStackCrosshairDomUpdate(
  element: HTMLElement | null,
  x: number | null,
  state: StackCrosshairDomState,
): boolean {
  if (x === state.lastAppliedX) {
    return false;
  }
  if (element) {
    if (x === null) {
      element.classList.add(STACK_CROSSHAIR_HIDDEN_CLASS);
      element.style.transform = 'translateX(0)';
    } else {
      element.classList.remove(STACK_CROSSHAIR_HIDDEN_CLASS);
      element.style.transform = `translateX(${x}px)`;
    }
  }
  state.lastAppliedX = x;
  return true;
}

/** Resolves snapped stack crosshair X from a pointer event on the stack. */
export function resolveStackCrosshairFromPointer(
  clientX: number,
  refs: StackCrosshairPaneRefs,
): number | null {
  const { paneId, stackContainer, chartContainer, chart } = refs;
  if (!paneId || !stackContainer || !chartContainer || !chart) {
    return null;
  }
  return resolveStackCrosshairXFromClient(
    clientX,
    stackContainer,
    chart,
    chartContainer,
  );
}

export interface StackCrosshairPointerCallbacks {
  onPointerMove: (clientX: number) => void;
  onPointerLeave: () => void;
}

/**
 * Attaches capture-phase stack pointer listeners so overlay updates before pane
 * charts paint their native crosshair.
 */
export function attachStackCrosshairPointerBinding(
  container: HTMLElement,
  callbacks: StackCrosshairPointerCallbacks,
  runOutsideAngular: (fn: () => void) => void = (fn) => fn(),
): () => void {
  const onMove = (event: MouseEvent): void => {
    runOutsideAngular(() => {
      callbacks.onPointerMove(event.clientX);
    });
  };
  const onLeave = (): void => {
    runOutsideAngular(() => {
      callbacks.onPointerLeave();
    });
  };
  container.addEventListener('mousemove', onMove, {
    capture: true,
    passive: true,
  });
  container.addEventListener('mouseleave', onLeave, { passive: true });
  return () => {
    container.removeEventListener('mousemove', onMove, true);
    container.removeEventListener('mouseleave', onLeave);
  };
}

/** Returns false when pointer events should not drive stack crosshair updates. */
export function shouldHandleStackCrosshairPointer(
  isPointerIgnored: boolean,
): boolean {
  return !isPointerIgnored;
}

/** Returns true when listener options use capture phase (regression guard). */
export function stackCrosshairUsesCapturePhase(
  options: boolean | AddEventListenerOptions | undefined,
): boolean {
  if (options === true) {
    return true;
  }
  if (options && typeof options === 'object') {
    return options.capture === true;
  }
  return false;
}
