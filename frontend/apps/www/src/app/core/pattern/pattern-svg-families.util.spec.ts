// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import { buildPatternRichSvg } from './pattern-svg-families.util';
import { defaultPlotRect, priceToY } from './pattern-viewport-pixel.util';

describe('buildPatternRichSvg', () => {
  it('includes title and legend for descending triangle', () => {
    const svg = buildPatternRichSvg(
      {
        id: 'descending_triangle',
        name: 'Descending Triangle',
        bias: 'bearish',
        targets: [45_000],
        invalidation: 70_000,
        lines: [
          {
            label: 'upper',
            fromTime: 10,
            fromPrice: 68_000,
            toTime: 90,
            toPrice: 62_000,
          },
          {
            label: 'lower',
            fromTime: 20,
            fromPrice: 60_000,
            toTime: 90,
            toPrice: 58_000,
          },
        ],
      },
      {
        bar_offset: 0,
        bar_count: 100,
        price_low: 40_000,
        price_high: 75_000,
      },
      800,
      400,
      [],
    );
    expect(svg).toContain('DESCENDING TRIANGLE');
    expect(svg).toContain('>bearish<');
    expect(svg).toContain('TARGET');
    expect(svg).toContain('INVALIDATION');
    expect(svg).toContain('UPPER TRENDLINE');
    expect(svg).toContain('<svg');
  });

  it('includes shoulder labels for inverse head and shoulders', () => {
    const candles = Array.from({ length: 100 }, (_, index) => ({
      open_time: index * 3_600_000,
      open: 58_000,
      high: 59_000,
      low: 55_000,
      close: 58_500,
      volume: 1,
    }));
    const svg = buildPatternRichSvg(
      {
        id: 'inverse_head_and_shoulders',
        name: 'Inverse Head and Shoulders',
        bias: 'bullish',
        levels: [{ label: 'neckline', price: 60_000 }],
        targets: [68_000],
        invalidation: 55_000,
        lines: [
          {
            label: 'left_shoulder',
            fromTime: 20,
            fromPrice: 58_000,
            toTime: 20,
            toPrice: 58_000,
          },
          {
            label: 'head',
            fromTime: 40,
            fromPrice: 55_000,
            toTime: 40,
            toPrice: 55_000,
          },
          {
            label: 'right_shoulder',
            fromTime: 60,
            fromPrice: 57_500,
            toTime: 60,
            toPrice: 57_500,
          },
        ],
      },
      {
        bar_offset: 0,
        bar_count: 100,
        price_low: 50_000,
        price_high: 70_000,
      },
      800,
      400,
      candles,
    );
    expect(svg.toLowerCase()).toContain('left shoulder');
    expect(svg).toContain('NECKLINE');
    expect(svg).toContain('INVERSE HEAD AND SHOULDERS');
    expect(svg).toContain('>bullish<');
    expect(svg).toContain('<polygon');
    expect(svg).not.toContain('height="12"');
    expect(svg).toContain('rgba(38, 166, 154');
  });

  it('maps level and trendline to the same Y for the same price', () => {
    const viewport = {
      bar_offset: 0,
      bar_count: 100,
      price_low: 40_000,
      price_high: 75_000,
    };
    const plotRect = defaultPlotRect(800, 400);
    const sharedPrice = 62_000;
    const expectedY = priceToY(sharedPrice, viewport, plotRect);
    const svg = buildPatternRichSvg(
      {
        id: 'descending_triangle',
        name: 'Descending Triangle',
        bias: 'bearish',
        targets: [45_000],
        invalidation: sharedPrice,
        lines: [
          {
            label: 'upper',
            fromTime: 10,
            fromPrice: sharedPrice,
            toTime: 90,
            toPrice: sharedPrice,
          },
          {
            label: 'lower',
            fromTime: 20,
            fromPrice: 58_000,
            toTime: 90,
            toPrice: 56_000,
          },
        ],
      },
      viewport,
      800,
      400,
      [],
      plotRect,
    );
    expect(svg).toContain(`y1="${expectedY}"`);
    expect(svg).toContain(`y2="${expectedY}"`);
  });

  it('draws double-top zones, neckline to exit, and no wedge trendlines', () => {
    const candles = Array.from({ length: 100 }, (_, index) => ({
      open_time: index * 3_600_000,
      open: 60_000,
      high: 62_000 + (index === 55 || index === 75 ? 2_000 : 0),
      low: 58_000,
      close: 60_500,
      volume: 1,
    }));
    const neckline = 60_000;
    const svg = buildPatternRichSvg(
      {
        id: 'double_top',
        name: 'Double Top',
        bias: 'bearish',
        targets: [55_000],
        invalidation: 63_000,
        levels: [{ label: 'neckline', price: neckline }],
        start_time: 10,
        end_time: 80,
        lines: [
          {
            label: 'peak_1',
            fromTime: 55,
            fromPrice: 64_000,
            toTime: 55,
            toPrice: 64_000,
          },
          {
            label: 'peak_2',
            fromTime: 75,
            fromPrice: 64_000,
            toTime: 75,
            toPrice: 64_000,
          },
          {
            label: 'neckline',
            fromTime: 15,
            fromPrice: neckline,
            toTime: 75,
            toPrice: neckline,
          },
        ],
      },
      {
        bar_offset: 0,
        bar_count: 100,
        price_low: 52_000,
        price_high: 66_000,
      },
      800,
      400,
      candles,
    );
    expect(svg).toContain('<polygon');
    expect(svg).toContain('NECKLINE');
    expect(svg).not.toContain('height="12"');
    expect(svg).not.toContain('LEFT PEAK');
    expect(svg).not.toContain('RIGHT PEAK');
    const zonePolygons = [
      ...svg.matchAll(
        /<polygon points="([^"]+)" fill="rgba\([^"]+\)" stroke="[^"]+" stroke-width="1.5" opacity="0.95"\/>/g,
      ),
    ];
    expect(zonePolygons.length).toBe(2);
    expect(
      zonePolygons.every((match) => match[1]?.split(' ').length === 3),
    ).toBe(true);
    const diagonalLines = [
      ...svg.matchAll(
        /<line x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)"[^/]*\/>/g,
      ),
    ].filter(
      (match) =>
        Math.abs(Number(match[2]) - Number(match[4])) > 2 &&
        !(Number(match[1]) === 0 && Number(match[3]) === 800),
    );
    expect(diagonalLines).toHaveLength(1);
    expect(svg).toContain('circle');
  });

  it('ignores spurious wedge trendlines on double top rich export', () => {
    const candles = Array.from({ length: 100 }, (_, index) => ({
      open_time: index * 3_600_000,
      open: 60_000,
      high: 62_000 + (index === 55 || index === 75 ? 2_000 : 0),
      low: 58_000,
      close: 60_500,
      volume: 1,
    }));
    const svg = buildPatternRichSvg(
      {
        id: 'double_top',
        name: 'Double Top',
        bias: 'bearish',
        levels: [{ label: 'neckline', price: 60_000 }],
        start_time: 10,
        end_time: 80,
        lines: [
          {
            label: 'peak_1',
            fromTime: 55,
            fromPrice: 64_000,
            toTime: 55,
            toPrice: 64_000,
          },
          {
            label: 'peak_2',
            fromTime: 75,
            fromPrice: 64_000,
            toTime: 75,
            toPrice: 64_000,
          },
          {
            label: 'wedge_upper',
            fromTime: 0,
            fromPrice: 66_436,
            toTime: 99,
            toPrice: 62_259,
          },
          {
            label: 'wedge_lower',
            fromTime: 0,
            fromPrice: 66_436,
            toTime: 50,
            toPrice: 58_000,
          },
        ],
      },
      {
        bar_offset: 0,
        bar_count: 100,
        price_low: 52_000,
        price_high: 66_000,
      },
      800,
      400,
      candles,
    );
    expect(svg).toContain('<polygon');
    const wedgeLines = [
      ...svg.matchAll(
        /<line x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)"[^/]*\/>/g,
      ),
    ].filter((match) => Math.abs(Number(match[2]) - Number(match[4])) > 2);
    expect(wedgeLines).toHaveLength(0);
  });

  it('draws channel zone between boundary lines for descending triangle', () => {
    const svg = buildPatternRichSvg(
      {
        id: 'descending_triangle',
        name: 'Descending Triangle',
        bias: 'bearish',
        start_time: 10,
        end_time: 90,
        targets: [45_000],
        invalidation: 70_000,
        lines: [
          {
            label: 'upper',
            fromTime: 10,
            fromPrice: 68_000,
            toTime: 90,
            toPrice: 62_000,
          },
          {
            label: 'lower',
            fromTime: 10,
            fromPrice: 60_000,
            toTime: 90,
            toPrice: 58_000,
          },
        ],
      },
      {
        bar_offset: 0,
        bar_count: 100,
        price_low: 40_000,
        price_high: 75_000,
      },
      800,
      400,
      [],
    );
    const polygonMatch = svg.match(/<polygon points="([^"]+)"/);
    expect(polygonMatch).toBeTruthy();
    const coords = polygonMatch?.[1]?.split(' ').map((pair) => {
      const [x, y] = pair.split(',').map(Number);
      return { x, y };
    });
    expect(coords?.length).toBeGreaterThanOrEqual(4);
  });

  it('does not draw zone fill for unknown fallback family', () => {
    const svg = buildPatternRichSvg(
      {
        id: 'unknown_pattern',
        name: 'Unknown',
        bias: 'neutral',
        lines: [
          {
            label: 'upper',
            fromTime: 10,
            fromPrice: 68_000,
            toTime: 90,
            toPrice: 62_000,
          },
          {
            label: 'lower',
            fromTime: 10,
            fromPrice: 60_000,
            toTime: 90,
            toPrice: 58_000,
          },
        ],
      },
      {
        bar_offset: 0,
        bar_count: 100,
        price_low: 40_000,
        price_high: 75_000,
      },
      800,
      400,
      [],
    );
    expect(svg).not.toContain('<polygon');
    expect(svg).toMatch(/x1="\d+" y1="\d+" x2="\d+" y2="\d+"/);
  });

  it('aligns bear flag channel zone with snapped boundary lines', () => {
    const candles = Array.from({ length: 100 }, (_, index) => {
      const inFlag = index >= 70;
      const high = inFlag ? 62_000 + (index - 70) * 30 : 64_000;
      const low = inFlag ? 60_800 + (index - 70) * 25 : 63_500;
      return {
        open_time: index * 3_600_000,
        open: low,
        high,
        low,
        close: (high + low) / 2,
        volume: 1,
      };
    });
    const viewport = {
      bar_offset: 0,
      bar_count: 100,
      price_low: 58_000,
      price_high: 66_000,
    };
    const plotRect = defaultPlotRect(800, 400);
    const svg = buildPatternRichSvg(
      {
        id: 'bear_flag',
        name: 'Bear Flag',
        bias: 'bearish',
        start_time: 70,
        end_time: 95,
        targets: [60_000],
        invalidation: 63_000,
        lines: [
          {
            label: 'upper',
            fromTime: 70,
            fromPrice: 62_000,
            toTime: 95,
            toPrice: 62_800,
          },
          {
            label: 'lower',
            fromTime: 72,
            fromPrice: 60_800,
            toTime: 95,
            toPrice: 61_500,
          },
        ],
      },
      viewport,
      800,
      400,
      candles,
      plotRect,
    );
    const polygonMatch = svg.match(/<polygon points="([^"]+)"/);
    expect(polygonMatch).toBeTruthy();
    const channelLineMatches = [
      ...svg.matchAll(
        /<line x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)" stroke="[^"]+" stroke-width="2"[^/]*\/>/g,
      ),
    ].filter((match) => Math.abs(Number(match[2]) - Number(match[4])) > 1);
    expect(channelLineMatches.length).toBeGreaterThanOrEqual(2);
    const polygonYs = polygonMatch?.[1]
      ?.split(' ')
      .map((pair) => Number(pair.split(',')[1]));
    const lineYs = channelLineMatches.flatMap((match) => [
      Number(match[2]),
      Number(match[4]),
    ]);
    const minLineY = Math.min(...lineYs);
    const maxLineY = Math.max(...lineYs);
    const minPolyY = Math.min(...(polygonYs ?? [0]));
    const maxPolyY = Math.max(...(polygonYs ?? [0]));
    expect(minPolyY).toBeGreaterThanOrEqual(minLineY - 4);
    expect(maxPolyY).toBeLessThanOrEqual(maxLineY + 4);
  });

  it('skips H&S zone when only two swings are available', () => {
    const svg = buildPatternRichSvg(
      {
        id: 'inverse_head_and_shoulders',
        name: 'Inverse Head and Shoulders',
        bias: 'bullish',
        levels: [{ label: 'neckline', price: 60_000 }],
        lines: [
          {
            label: 'left_shoulder',
            fromTime: 20,
            fromPrice: 58_000,
            toTime: 20,
            toPrice: 58_000,
          },
          {
            label: 'head',
            fromTime: 40,
            fromPrice: 55_000,
            toTime: 40,
            toPrice: 55_000,
          },
        ],
      },
      {
        bar_offset: 0,
        bar_count: 100,
        price_low: 50_000,
        price_high: 70_000,
      },
      800,
      400,
      [],
    );
    expect(svg).not.toContain('<polygon');
    expect(svg).toContain('NECKLINE');
  });
});
