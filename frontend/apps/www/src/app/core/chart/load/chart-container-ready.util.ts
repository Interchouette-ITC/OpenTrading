// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** True when the chart container has a non-zero layout box. */
export function chartContainerHasLayout(container: HTMLElement): boolean {
  return container.clientWidth > 0 && container.clientHeight > 0;
}

export interface ChartContainerReadyHandle {
  abort(): void;
}

/** Runs fn once the chart container exists and has non-zero width/height. */
export function runWhenChartContainerReady(
  getContainer: () => HTMLElement | undefined | null,
  run: (container: HTMLElement) => void,
): ChartContainerReadyHandle {
  let resizeObserver: ResizeObserver | null = null;
  let scheduled = false;
  let done = false;
  let aborted = false;
  let waitForElementRafId: number | null = null;

  const cleanup = (): void => {
    resizeObserver?.disconnect();
    resizeObserver = null;
    scheduled = false;
    if (waitForElementRafId != null) {
      cancelAnimationFrame(waitForElementRafId);
      waitForElementRafId = null;
    }
  };

  const abort = (): void => {
    if (aborted) {
      return;
    }
    aborted = true;
    done = true;
    cleanup();
  };

  const deliver = (container: HTMLElement): void => {
    if (done || aborted) {
      return;
    }
    done = true;
    cleanup();
    run(container);
  };

  const tryDeliver = (): void => {
    if (done || aborted || scheduled) {
      return;
    }
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      if (aborted) {
        return;
      }
      const el = getContainer();
      if (el && chartContainerHasLayout(el)) {
        deliver(el);
      }
    });
  };

  const waitForSize = (container: HTMLElement): void => {
    if (aborted) {
      return;
    }
    if (chartContainerHasLayout(container)) {
      tryDeliver();
      return;
    }
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    resizeObserver = new ResizeObserver(() => {
      tryDeliver();
    });
    resizeObserver.observe(container);
  };

  const waitForElement = (): void => {
    if (aborted) {
      return;
    }
    const container = getContainer();
    if (container) {
      waitForSize(container);
      return;
    }
    waitForElementRafId = requestAnimationFrame(() => {
      waitForElementRafId = null;
      waitForElement();
    });
  };

  waitForElement();
  return { abort };
}
