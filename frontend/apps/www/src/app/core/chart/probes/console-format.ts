// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

function formatRange(from: unknown, to: unknown): string {
  return `[${from},${to}]`;
}

function formatLogicalRange(value: unknown): string {
  if (!value || typeof value !== 'object') {
    return 'null';
  }
  const range = value as { from?: unknown; to?: unknown };
  return formatRange(range.from, range.to);
}

/** Returns flat log lines for chart-load debug events. */
export function formatChartLoadPayload(
  event: string,
  payload: Record<string, unknown>,
): string[] {
  const lines: string[] = [];

  if (event === 'live_tick_begin') {
    lines.push(
      `  tickId=${payload['tickId']} prev=${payload['prevCount']} new=${payload['newCount']} barAdded=${payload['barAdded']} tailAdvanced=${payload['tailAdvanced']} panes=${payload['paneCount']}`,
    );
    lines.push(
      `  tailMs=${payload['tailOpenTimeMs']} prevTailMs=${payload['prevTailOpenTimeMs']} intervalSec=${payload['barIntervalSec']} startLogical=${formatLogicalRange(payload['startLogical'])} startTime=${formatLogicalRange(payload['startTime'])}`,
    );
    return lines;
  }

  if (event === 'live_tick_pane_ready') {
    lines.push(
      `  tickId=${payload['tickId']} pane=${payload['paneId']} ready=${payload['readyCount']}/${payload['paneCount']}`,
    );
    return lines;
  }

  if (event === 'live_tick_barrier_wait') {
    lines.push(
      `  tickId=${payload['tickId']} attempt=${payload['attempt']} ready=${payload['readyCount']}/${payload['paneCount']} missing=${JSON.stringify(payload['missingPaneIds'])}`,
    );
    return lines;
  }

  if (event === 'live_tick_barrier_force_commit') {
    lines.push(
      `  tickId=${payload['tickId']} attempt=${payload['attempt']} ready=${payload['readyCount']}/${payload['paneCount']} (commit without all panes)`,
    );
    return lines;
  }

  if (event === 'live_tick_viewport_commit') {
    const commitMode =
      payload['extended'] === true
        ? 'bar_add_scroll'
        : payload['holdViewportAtTickStart'] === true
          ? 'head_roll_hold'
          : payload['barRemoved'] === true &&
              payload['logicalRangeToApply'] != null
            ? 'bar_remove_shift'
            : payload['logicalRangeToApply'] == null
              ? 'forming_no_scroll'
              : 'other';
    lines.push(
      `  tickId=${payload['tickId']} prev=${payload['prevCount']} new=${payload['newCount']} tailAdvanced=${payload['tailAdvanced']} barAdded=${payload['barAdded']} extended=${payload['extended']} commitMode=${commitMode}`,
    );
    lines.push(
      `  logical base=${formatLogicalRange(payload['rangeBase'])} before=${formatLogicalRange(payload['rangeBefore'])} after=${formatLogicalRange(payload['rangeAfter'])}`,
    );
    lines.push(
      `  time before=${formatLogicalRange(payload['timeRangeBefore'])} after=${formatLogicalRange(payload['timeRangeAfter'])} tailMs=${payload['tailOpenTimeMs']} prevTailMs=${payload['prevTailOpenTimeMs']}`,
    );
    const panes = payload['panes'];
    if (Array.isArray(panes)) {
      for (const pane of panes) {
        if (!pane || typeof pane !== 'object') {
          continue;
        }
        const p = pane as Record<string, unknown>;
        lines.push(
          `  ${p['paneId']} before time=${formatLogicalRange(p['visibleTimeBefore'])} readback time=${formatLogicalRange(p['visibleTimeReadback'])} logical readback=${formatLogicalRange(p['logicalReadback'])}`,
        );
      }
    }
    return lines;
  }

  if (event === 'live_tick_sync_ok') {
    lines.push(
      `  tickId=${payload['tickId']} context=${payload['context']} panes=${payload['paneCount']} logical=${formatLogicalRange(payload['expectedLogical'])} time=${formatLogicalRange(payload['expectedTime'])}`,
    );
    return lines;
  }

  if (event === 'live_tick_sync_check') {
    lines.push(
      `  tickId=${payload['tickId']} misaligned=${payload['misaligned']} maxToDelta=${payload['maxToDelta']} maxTimeSec=${payload['maxTimeDeltaSec']}`,
    );
    lines.push(
      `  expected logical=${formatLogicalRange(payload['expectedLogical'])} time=${formatLogicalRange(payload['expectedTime'])}`,
    );
    const panes = payload['panes'];
    if (Array.isArray(panes)) {
      for (const pane of panes) {
        if (!pane || typeof pane !== 'object') {
          continue;
        }
        const p = pane as Record<string, unknown>;
        lines.push(
          `  ${p['paneId']} logical=${formatLogicalRange(p['logicalRange'])} time=${formatLogicalRange(p['timeRange'])} bars=${p['candleCount']}`,
        );
      }
    }
    return lines;
  }

  if (event === 'live_pane_apply') {
    lines.push(
      `  pane=${payload['paneId']} path=${payload['path']} candles=${payload['candleCount'] ?? '?'}`,
    );
    return lines;
  }

  if (event === 'sync_initial_publish') {
    lines.push(
      `  source=${payload['sourcePaneId']} logical=${formatLogicalRange(payload['logicalRange'])} targets=${JSON.stringify(payload['targetPaneIds'])}`,
    );
    return lines;
  }

  if (event === 'load_settled') {
    lines.push(
      `  loadId=${payload['loadId']} settleAttempts=${payload['settleAttemptCount'] ?? '?'} panes=${payload['paneCount']} aligned=${payload['allAligned']} logical=${formatLogicalRange(payload['logicalRange'])}`,
    );
    return lines;
  }

  if (event === 'load_settle_alignment') {
    lines.push(
      `  loadId=${payload['loadId']} candles=${payload['candleCount']} published=${formatLogicalRange(payload['publishedRange'])}`,
    );
    const panes = payload['panes'];
    if (Array.isArray(panes)) {
      for (const pane of panes) {
        if (!pane || typeof pane !== 'object') {
          continue;
        }
        const p = pane as Record<string, unknown>;
        lines.push(
          `  ${p['paneId']} logical=${formatLogicalRange(p['logicalRange'])} series=${p['seriesLength'] ?? '?'} candles=${p['candleCount'] ?? '?'} priceScaleWidth=${p['priceScaleWidth'] ?? '?'}`,
        );
      }
    }
    return lines;
  }

  if (event === 'tail_crosshair_probe') {
    lines.push(`  crosshairX=${payload['crosshairX']}`);
    const panes = payload['panes'];
    if (Array.isArray(panes)) {
      for (const pane of panes) {
        if (!pane || typeof pane !== 'object') {
          continue;
        }
        const p = pane as Record<string, unknown>;
        lines.push(
          `  ${p['paneId']} logical=${formatLogicalRange(p['logicalRange'])} series=${p['seriesLength'] ?? '?'} candles=${p['candleCount'] ?? '?'} priceScaleWidth=${p['priceScaleWidth'] ?? '?'}`,
        );
      }
    }
    return lines;
  }

  return [JSON.stringify(payload)];
}
