// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IChartApi } from 'lightweight-charts';
import {
  STACK_CROSSHAIR_HIDDEN_CLASS,
  applyStackCrosshairDomUpdate,
  attachStackCrosshairPointerBinding,
  resolveStackCrosshairFromPointer,
  shouldHandleStackCrosshairPointer,
  stackCrosshairUsesCapturePhase,
} from './chart-stack-crosshair-binding.util';

describe('applyStackCrosshairDomUpdate', () => {
  it('positions overlay with direct px transform and skips duplicate updates', () => {
    const element = document.createElement('div');
    const state = { lastAppliedX: null as number | null };

    expect(applyStackCrosshairDomUpdate(element, 142, state)).toBe(true);
    expect(element.style.transform).toBe('translateX(142px)');
    expect(element.classList.contains(STACK_CROSSHAIR_HIDDEN_CLASS)).toBe(
      false,
    );
    expect(state.lastAppliedX).toBe(142);

    expect(applyStackCrosshairDomUpdate(element, 142, state)).toBe(false);
    expect(element.style.transform).toBe('translateX(142px)');
  });

  it('hides overlay and resets transform on clear', () => {
    const element = document.createElement('div');
    const state = { lastAppliedX: 90 as number | null };

    expect(applyStackCrosshairDomUpdate(element, null, state)).toBe(true);
    expect(element.classList.contains(STACK_CROSSHAIR_HIDDEN_CLASS)).toBe(true);
    expect(element.style.transform).toBe('translateX(0px)');
    expect(state.lastAppliedX).toBeNull();
  });
});

describe('resolveStackCrosshairFromPointer', () => {
  it('returns null when reference pane is not ready', () => {
    expect(
      resolveStackCrosshairFromPointer(100, {
        paneId: null,
        stackContainer: document.createElement('div'),
        chartContainer: document.createElement('div'),
        chart: {} as IChartApi,
      }),
    ).toBeNull();
  });
});

describe('attachStackCrosshairPointerBinding', () => {
  let addEventListenerSpy: ReturnType<typeof vi.spyOn>;
  let removeEventListenerSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    addEventListenerSpy = vi.spyOn(HTMLElement.prototype, 'addEventListener');
    removeEventListenerSpy = vi.spyOn(
      HTMLElement.prototype,
      'removeEventListener',
    );
  });

  afterEach(() => {
    addEventListenerSpy.mockRestore();
    removeEventListenerSpy.mockRestore();
  });

  it('registers capture-phase mousemove before pane charts handle pointer', () => {
    const container = document.createElement('div');
    const onPointerMove = vi.fn();
    const onPointerLeave = vi.fn();

    attachStackCrosshairPointerBinding(container, {
      onPointerMove,
      onPointerLeave,
    });

    const mouseMoveCall = addEventListenerSpy.mock.calls.find(
      ([eventName]: [string, ...unknown[]]) => eventName === 'mousemove',
    );
    expect(mouseMoveCall).toBeDefined();
    expect(
      stackCrosshairUsesCapturePhase(
        mouseMoveCall?.[2] as AddEventListenerOptions | undefined,
      ),
    ).toBe(true);
  });

  it('updates overlay from pointer move outside Angular zone wrapper', () => {
    const container = document.createElement('div');
    const onPointerMove = vi.fn();
    const runOutsideAngular = vi.fn((fn: () => void) => fn());

    attachStackCrosshairPointerBinding(
      container,
      {
        onPointerMove,
        onPointerLeave: vi.fn(),
      },
      runOutsideAngular,
    );

    container.dispatchEvent(
      new MouseEvent('mousemove', { clientX: 220, bubbles: true }),
    );

    expect(runOutsideAngular).toHaveBeenCalledTimes(1);
    expect(onPointerMove).toHaveBeenCalledWith(220);
  });

  it('detaches listeners on cleanup', () => {
    const container = document.createElement('div');
    const detach = attachStackCrosshairPointerBinding(container, {
      onPointerMove: vi.fn(),
      onPointerLeave: vi.fn(),
    });

    detach();

    expect(removeEventListenerSpy).toHaveBeenCalled();
  });
});

describe('stack crosshair regression contract', () => {
  it('documents capture listener requirement', () => {
    expect(stackCrosshairUsesCapturePhase({ capture: true })).toBe(true);
    expect(stackCrosshairUsesCapturePhase({ capture: false })).toBe(false);
    expect(stackCrosshairUsesCapturePhase(undefined)).toBe(false);
  });

  it('skips pointer handling while section resize drag is active', () => {
    expect(shouldHandleStackCrosshairPointer(true)).toBe(false);
    expect(shouldHandleStackCrosshairPointer(false)).toBe(true);
  });
});
