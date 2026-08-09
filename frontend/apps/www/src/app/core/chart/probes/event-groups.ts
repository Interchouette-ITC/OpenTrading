// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

export type ChartProbeEventGroup =
  | 'load'
  | 'sync'
  | 'viewport'
  | 'paint'
  | 'other';

const LOAD_EVENTS = new Set([
  'load_start',
  'load_commit',
  'load_settled',
  'load_settle_alignment',
  'load_complete',
  'pane_ready',
  'pane_ready_blocked',
  'candles_received',
  'candles_buffered_ignored',
]);

const SYNC_EVENTS = new Set([
  'sync_pause',
  'sync_resume',
  'sync_initial_publish',
  'sync_viewport_carry_live_edge',
  'sync_viewport_carry_time',
  'live_tick_sync_ok',
  'live_tick_sync_check',
  'live_tick_begin',
  'live_tick_pane_ready',
  'live_tick_barrier_wait',
  'live_tick_barrier_force_commit',
]);

const VIEWPORT_EVENTS = new Set([
  'viewport_interaction',
  'viewport_extended',
  'live_tick_viewport_commit',
]);

const PAINT_EVENTS = new Set([
  'candle_paint_seal',
  'ah_paint_seal',
  'pane_setdata_before',
  'pane_setdata_after',
  'live_pane_apply',
]);

/** Maps a diagnostics event name to a console group. */
export function chartProbeEventGroup(event: string): ChartProbeEventGroup {
  if (LOAD_EVENTS.has(event)) {
    return 'load';
  }
  if (SYNC_EVENTS.has(event)) {
    return 'sync';
  }
  if (VIEWPORT_EVENTS.has(event)) {
    return 'viewport';
  }
  if (PAINT_EVENTS.has(event)) {
    return 'paint';
  }
  return 'other';
}
