// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  chartContainerHasLayout,
  runWhenChartContainerReady,
} from './chart-container-ready.util';

describe('chart-container-ready.util', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('chartContainerHasLayout requires non-zero width and height', () => {
    const el = document.createElement('div');
    Object.defineProperty(el, 'clientWidth', { value: 0, configurable: true });
    Object.defineProperty(el, 'clientHeight', {
      value: 100,
      configurable: true,
    });
    expect(chartContainerHasLayout(el)).toBe(false);

    Object.defineProperty(el, 'clientWidth', {
      value: 120,
      configurable: true,
    });
    expect(chartContainerHasLayout(el)).toBe(true);
  });

  it('runWhenChartContainerReady runs immediately when container is sized', async () => {
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      setTimeout(() => cb(0), 0);
      return 1;
    });
    const el = document.createElement('div');
    Object.defineProperty(el, 'clientWidth', {
      value: 640,
      configurable: true,
    });
    Object.defineProperty(el, 'clientHeight', {
      value: 240,
      configurable: true,
    });
    const run = vi.fn();

    runWhenChartContainerReady(() => el, run);

    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(run).toHaveBeenCalledWith(el);
  });

  it('runWhenChartContainerReady waits for layout via ResizeObserver', () => {
    const observerHolder: { cb?: ResizeObserverCallback } = {};
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: ResizeObserverCallback) {
          observerHolder.cb = cb;
        }
        observe(): void {
          /* mock */
        }
        disconnect(): void {
          /* mock */
        }
      },
    );
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    });

    const el = document.createElement('div');
    Object.defineProperty(el, 'clientWidth', { value: 0, configurable: true });
    Object.defineProperty(el, 'clientHeight', { value: 0, configurable: true });
    const run = vi.fn();

    runWhenChartContainerReady(() => el, run);
    expect(run).not.toHaveBeenCalled();

    Object.defineProperty(el, 'clientWidth', {
      value: 640,
      configurable: true,
    });
    Object.defineProperty(el, 'clientHeight', {
      value: 240,
      configurable: true,
    });
    observerHolder.cb?.([], {} as ResizeObserver);

    return new Promise<void>((resolve) => {
      setTimeout(() => {
        expect(run).toHaveBeenCalledWith(el);
        resolve();
      }, 5);
    });
  });

  it('runWhenChartContainerReady waits until container ref exists', () => {
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      setTimeout(() => cb(0), 0);
      return 1;
    });
    const el = document.createElement('div');
    Object.defineProperty(el, 'clientWidth', {
      value: 640,
      configurable: true,
    });
    Object.defineProperty(el, 'clientHeight', {
      value: 240,
      configurable: true,
    });
    let container: HTMLElement | null = null;
    const run = vi.fn();

    runWhenChartContainerReady(() => container, run);
    expect(run).not.toHaveBeenCalled();

    container = el;
    return new Promise<void>((resolve) => {
      setTimeout(() => {
        expect(run).toHaveBeenCalledWith(el);
        resolve();
      }, 5);
    });
  });

  it('runWhenChartContainerReady abort prevents callback', async () => {
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      setTimeout(() => cb(0), 0);
      return 1;
    });
    const el = document.createElement('div');
    Object.defineProperty(el, 'clientWidth', {
      value: 640,
      configurable: true,
    });
    Object.defineProperty(el, 'clientHeight', {
      value: 240,
      configurable: true,
    });
    const run = vi.fn();

    const handle = runWhenChartContainerReady(() => el, run);
    handle.abort();

    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(run).not.toHaveBeenCalled();
  });

  it('runWhenChartContainerReady abort during ResizeObserver wait prevents callback', () => {
    const observerHolder: { cb?: ResizeObserverCallback } = {};
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: ResizeObserverCallback) {
          observerHolder.cb = cb;
        }
        observe(): void {
          /* mock */
        }
        disconnect(): void {
          /* mock */
        }
      },
    );
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    });

    const el = document.createElement('div');
    Object.defineProperty(el, 'clientWidth', { value: 0, configurable: true });
    Object.defineProperty(el, 'clientHeight', { value: 0, configurable: true });
    const run = vi.fn();

    const handle = runWhenChartContainerReady(() => el, run);
    handle.abort();

    Object.defineProperty(el, 'clientWidth', {
      value: 640,
      configurable: true,
    });
    Object.defineProperty(el, 'clientHeight', {
      value: 240,
      configurable: true,
    });
    observerHolder.cb?.([], {} as ResizeObserver);

    expect(run).not.toHaveBeenCalled();
  });
});
