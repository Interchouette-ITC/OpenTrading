// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { DETAIL_MIN_EPSILON } from './sidebar-layout.constants';

/**
 * Plans a healed content-fit ceiling when the stored ceiling is overstated
 * relative to page rem. Returns null when no change is needed.
 */
export function planHealOverstatedContentFitCeiling(args: {
  ceilingRem: number | null;
  pageRem: number;
  measuredRem: number;
  pageCapRem: number;
  loadingSlotCapRem: number | null;
  defaultRem: number;
  detailMinEpsilon: number;
}): number | null {
  const ceiling = args.ceilingRem;
  if (ceiling == null) {
    return null;
  }
  if (args.pageRem <= 0 || ceiling <= args.pageRem * 0.75 + 0.01) {
    return null;
  }
  if (args.measuredRem > args.detailMinEpsilon) {
    return Math.min(args.measuredRem, args.pageCapRem);
  }
  if (args.loadingSlotCapRem != null) {
    return args.loadingSlotCapRem;
  }
  if (args.pageCapRem > args.detailMinEpsilon) {
    return args.pageCapRem;
  }
  return args.defaultRem;
}

/** Inputs for choosing a content-fit rem under a page cap. */
export interface ContentFitPickArgs {
  pageCapRem: number;
  loadingSlotCapRem: number | null;
  measuredRem: number;
  naturalRem: number | null;
  ceilingRem: number | null;
  storedRem: number;
  defaultRem: number;
  storedDefaultSlackRem: number;
}

/**
 * Picks content-fit rem: loading cap, else measured/natural, else ceiling,
 * else stored (within default+slack), else default — each min'd with pageCap.
 */
export function planContentFitRem(args: ContentFitPickArgs): number {
  if (args.loadingSlotCapRem != null) {
    return args.loadingSlotCapRem;
  }
  const content =
    args.measuredRem > DETAIL_MIN_EPSILON
      ? args.measuredRem
      : args.naturalRem != null && args.naturalRem > DETAIL_MIN_EPSILON
        ? args.naturalRem
        : 0;
  if (content > DETAIL_MIN_EPSILON) {
    return Math.min(content, args.pageCapRem);
  }
  const fromCeiling = args.ceilingRem ?? 0;
  if (fromCeiling > DETAIL_MIN_EPSILON) {
    return Math.min(fromCeiling, args.pageCapRem);
  }
  if (
    args.storedRem > DETAIL_MIN_EPSILON &&
    args.storedRem <= args.defaultRem + args.storedDefaultSlackRem
  ) {
    return Math.min(args.storedRem, args.pageCapRem);
  }
  return Math.min(args.defaultRem, args.pageCapRem);
}
