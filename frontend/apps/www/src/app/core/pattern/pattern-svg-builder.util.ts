// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  PATTERN_INVALIDATION_COLOR,
  PATTERN_SHAPE_BEARISH_COLOR,
  PATTERN_SHAPE_BULLISH_COLOR,
  PATTERN_SHAPE_NEUTRAL_COLOR,
  PATTERN_TARGET_COLOR,
} from '../constants/colors';
import {
  computePatternBadgeLayout,
  formatPatternBadgeDisplay,
} from './pattern-screenshot-badge.util';
import type { PixelPoint, PlotRect } from './pattern-viewport-pixel.util';
import { timeScaleBandHeight } from './pattern-capture-snapshot.util';
import { isValidZonePolygon } from './pattern-zone-geometry.util';

export type SvgBias = 'bullish' | 'bearish' | 'neutral';

export interface SvgLineStyle {
  color: string;
  width?: number;
  dash?: string;
  opacity?: number;
  glow?: boolean;
}

export interface LegendItem {
  label: string;
  color: string;
  dash?: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Bias from string. */
export function biasFromString(bias: string | undefined): SvgBias {
  const normalized = (bias ?? 'neutral').toLowerCase();
  if (normalized === 'bullish') return 'bullish';
  if (normalized === 'bearish') return 'bearish';
  return 'neutral';
}

/** Bias color. */
export function biasColor(bias: SvgBias): string {
  if (bias === 'bullish') return PATTERN_SHAPE_BULLISH_COLOR;
  if (bias === 'bearish') return PATTERN_SHAPE_BEARISH_COLOR;
  return PATTERN_SHAPE_NEUTRAL_COLOR;
}

/** Bias fill. */
export function biasFill(bias: SvgBias, opacity = 0.2): string {
  const hex = biasColor(bias);
  const r = Number.parseInt(hex.slice(1, 3), 16);
  const g = Number.parseInt(hex.slice(3, 5), 16);
  const b = Number.parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

export interface HorizontalLabelPlan {
  anchorY: number;
  label: string;
  color: string;
}

const LEFT_LABEL_CHIP_H = 16;
const LEFT_LABEL_CHIP_GAP = 4;
const LEFT_LABEL_CHIP_OFFSET = 18;

const LABEL_FONT = 'system-ui,sans-serif';
const LABEL_FONT_SIZE = 9;
const LABEL_FONT_WEIGHT = 600;
const LABEL_CHIP_BG = 'rgba(15,17,23,0.88)';
const LABEL_CHIP_RX = 3;

const LEFT_LABEL_CHIP_MIN_Y_GAP = 4;
const CHIP_X_START = 8;
const CHIP_X_STAGGER = 4;

/** Width in SVG units for a left horizontal label chip. */
export function horizontalLabelChipWidth(label: string): number {
  const text = label.toUpperCase();
  return Math.min(96, Math.max(52, text.length * 5.6));
}

/** Stacks left horizontal label chips when anchor Y values are too close. */
export function layoutLeftLabelChips(
  entries: HorizontalLabelPlan[],
): { chipX: number; chipY: number; label: string; color: string }[] {
  const sorted = [...entries].sort((a, b) => a.anchorY - b.anchorY);
  const placed: { top: number; bottom: number; left: number; right: number }[] =
    [];
  const out: {
    anchorY: number;
    chipX: number;
    chipY: number;
    label: string;
    color: string;
  }[] = [];

  for (const entry of sorted) {
    const chipW = horizontalLabelChipWidth(entry.label);
    let chipTop = entry.anchorY - LEFT_LABEL_CHIP_OFFSET;
    let chipX = CHIP_X_START;

    const inSameYBand = out.some(
      (prev) =>
        Math.abs(prev.anchorY - entry.anchorY) <= LEFT_LABEL_CHIP_MIN_Y_GAP,
    );
    if (inSameYBand) {
      chipTop =
        out.find(
          (prev) =>
            Math.abs(prev.anchorY - entry.anchorY) <= LEFT_LABEL_CHIP_MIN_Y_GAP,
        )?.chipY ?? chipTop;
      const bandRight = out
        .filter(
          (prev) =>
            Math.abs(prev.anchorY - entry.anchorY) <= LEFT_LABEL_CHIP_MIN_Y_GAP,
        )
        .reduce(
          (max, prev) =>
            Math.max(max, prev.chipX + horizontalLabelChipWidth(prev.label)),
          CHIP_X_START,
        );
      chipX = bandRight + CHIP_X_STAGGER;
    } else {
      for (const prev of placed) {
        const overlaps =
          chipTop < prev.bottom + LEFT_LABEL_CHIP_GAP &&
          chipTop + LEFT_LABEL_CHIP_H > prev.top - LEFT_LABEL_CHIP_GAP;
        if (overlaps) {
          chipTop = prev.bottom + LEFT_LABEL_CHIP_GAP;
        }
      }
    }

    placed.push({
      top: chipTop,
      bottom: chipTop + LEFT_LABEL_CHIP_H,
      left: chipX,
      right: chipX + chipW,
    });
    out.push({
      anchorY: entry.anchorY,
      chipX,
      chipY: chipTop,
      label: entry.label,
      color: entry.color,
    });
  }
  return out.map(({ chipX, chipY, label, color }) => ({
    chipX,
    chipY,
    label,
    color,
  }));
}

/** Title banner. */
export function titleBanner(
  text: string,
  bias: SvgBias,
  width: number,
): string {
  const display = formatPatternBadgeDisplay(text, bias);
  const layout = computePatternBadgeLayout(width, display);
  const title = escapeXml(layout.display.title);
  const biasText = escapeXml(layout.display.biasLabel);
  const fontSizeTitle = Math.round(12 * layout.scale);
  const fontSizeBias = Math.round(11 * layout.scale);
  return `
    <rect x="${layout.boxX}" y="${layout.boxY}" width="${layout.boxW}" height="${layout.boxH}" rx="4" fill="rgba(15,17,23,0.9)" stroke="${layout.display.biasColor}" stroke-width="1.5"/>
    <text x="${layout.titleX}" y="${layout.textY}" dominant-baseline="middle" fill="#ffffff" font-size="${fontSizeTitle}" font-weight="700" font-family="${LABEL_FONT}">${title}</text>
    <text x="${layout.biasX}" y="${layout.textY}" dominant-baseline="middle" fill="${layout.display.biasColor}" font-size="${fontSizeBias}" font-weight="500" font-family="${LABEL_FONT}">${biasText}</text>
  `;
}

function legendBoxMarkup(items: LegendItem[], y: number): string {
  const lineH = 12;
  const boxH = 8 + items.length * lineH;
  const lines = items
    .map((item, index) => {
      const ly = y + 13 + index * lineH;
      const dash = item.dash
        ? `stroke-dasharray="${item.dash}"`
        : 'stroke-dasharray="none"';
      return `
        <line x1="12" y1="${ly}" x2="30" y2="${ly}" stroke="${item.color}" stroke-width="1.5" ${dash}/>
        <text x="34" y="${ly + 3}" fill="#e5e7eb" font-size="${LABEL_FONT_SIZE}" font-family="${LABEL_FONT}">${escapeXml(item.label)}</text>
      `;
    })
    .join('');
  return `
    <rect x="6" y="${y}" width="132" height="${boxH}" rx="3" fill="rgba(15,17,23,0.82)" stroke="${PATTERN_SHAPE_BULLISH_COLOR}" stroke-width="0.75"/>
    ${lines}
  `;
}

/** Vertical space reserved below the chart image for a hybrid SVG legend band. */
export function hybridLegendBandHeight(
  legendItemCount: number,
  margin = 8,
): number {
  const lineH = 12;
  const boxH = 8 + legendItemCount * lineH;
  return margin + boxH + margin;
}

/** Legend box. */
export function legendBox(
  items: LegendItem[],
  plotRect: PlotRect,
  imageHeight: number,
): string {
  const lineH = 12;
  const boxH = 8 + items.length * lineH;
  const timeScale = timeScaleBandHeight(imageHeight, plotRect);
  const margin = 4;
  const y = Math.max(
    plotRect.y + plotRect.height + 4,
    imageHeight - timeScale - boxH - margin,
  );
  return legendBoxMarkup(items, y);
}

/** Places the legend in the band below the embedded chart image. */
export function legendBoxBelowChart(
  items: LegendItem[],
  imageHeight: number,
  margin = 8,
): string {
  return legendBoxMarkup(items, imageHeight + margin);
}

/** Label box. */
export function labelBox(
  text: string,
  point: PixelPoint,
  bias: SvgBias,
): string {
  const color = biasColor(bias);
  const label = escapeXml(text.toUpperCase());
  const w = Math.max(72, label.length * 6.2);
  const x = point.x - w / 2;
  const y = point.y + 14;
  return `
    <rect x="${x}" y="${y}" width="${w}" height="${LEFT_LABEL_CHIP_H}" rx="${LABEL_CHIP_RX}" fill="${LABEL_CHIP_BG}" stroke="${color}" stroke-width="1"/>
    <text x="${point.x}" y="${y + 11}" text-anchor="middle" fill="${color}" font-size="${LABEL_FONT_SIZE}" font-weight="${LABEL_FONT_WEIGHT}" font-family="${LABEL_FONT}">${label}</text>
  `;
}

/** Horizontal rule. */
export function horizontalRule(
  y: number,
  width: number,
  style: SvgLineStyle,
): string {
  const dash = style.dash ? `stroke-dasharray="${style.dash}"` : '';
  const opacity = style.opacity ?? 1;
  return `<line x1="0" y1="${y}" x2="${width}" y2="${y}" stroke="${style.color}" stroke-width="${style.width ?? 1.5}" ${dash} opacity="${opacity}"/>`;
}

/** Horizontal label chip. */
export function horizontalLabelChip(
  chipY: number,
  label: string,
  color: string,
  chipX = CHIP_X_START,
): string {
  const text = escapeXml(label.toUpperCase());
  const chipW = horizontalLabelChipWidth(label);
  return `
    <rect x="${chipX}" y="${chipY}" width="${chipW}" height="${LEFT_LABEL_CHIP_H}" rx="${LABEL_CHIP_RX}" fill="${LABEL_CHIP_BG}" stroke="${color}" stroke-width="1"/>
    <text x="${chipX + chipW / 2}" y="${chipY + 11}" text-anchor="middle" fill="${color}" font-size="${LABEL_FONT_SIZE}" font-weight="${LABEL_FONT_WEIGHT}" font-family="${LABEL_FONT}">${text}</text>`;
}

/** Draws a horizontal rule; use {@link horizontalLabelChip} in a label layer above geometry. */
export function horizontalLine(
  y: number,
  width: number,
  style: SvgLineStyle,
  label?: string,
): string {
  const line = horizontalRule(y, width, style);
  if (!label) {
    return line;
  }
  const chip = horizontalLabelChip(
    y - LEFT_LABEL_CHIP_OFFSET,
    label,
    style.color,
  );
  return `${line}${chip}`;
}

/** Diagonal line. */
export function diagonalLine(
  from: PixelPoint,
  to: PixelPoint,
  style: SvgLineStyle,
): string {
  const dash = style.dash ? `stroke-dasharray="${style.dash}"` : '';
  const useGlow =
    style.glow === true ||
    (style.glow !== false &&
      style.width != null &&
      style.width >= 2.5 &&
      !style.dash);
  const glow = useGlow ? 'filter="url(#richGlow)"' : '';
  return `<line x1="${from.x}" y1="${from.y}" x2="${to.x}" y2="${to.y}" stroke="${style.color}" stroke-width="${style.width ?? 2}" ${dash} ${glow}/>`;
}

/** Diagonal line with label. */
export function diagonalLineWithLabel(
  from: PixelPoint,
  to: PixelPoint,
  style: SvgLineStyle,
  label: string,
  bias: SvgBias,
): string {
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  return `${diagonalLine(from, to, style)}${labelBox(label, mid, bias)}`;
}

/** Draws the single pattern exit-point dot at the right edge. */
export function exitPointMarker(point: PixelPoint, bias: SvgBias): string {
  return swingMarker(point, bias, 7);
}

/** Measured projection path. */
export function measuredProjectionPath(
  start: PixelPoint,
  targetY: number,
  endX: number,
  patternHeight: number,
  bias: SvgBias,
): string {
  const direction = bias === 'bearish' ? 1 : -1;
  const elbowY = start.y + direction * patternHeight * 0.55;
  return projectionPath(
    [start, { x: (start.x + endX) / 2, y: elbowY }, { x: endX, y: targetY }],
    bias,
  );
}

/** Svg glow defs. */
export function svgGlowDefs(): string {
  return `
    <defs>
      <filter id="richGlow" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="1.8" result="blur"/>
        <feMerge>
          <feMergeNode in="blur"/>
          <feMergeNode in="SourceGraphic"/>
        </feMerge>
      </filter>
    </defs>
  `;
}

/** Zone polygon. */
export function zonePolygon(
  points: PixelPoint[],
  bias: SvgBias,
  opacity = 0.2,
): string {
  if (points.length < 3) return '';
  const coords = points.map((p) => `${p.x},${p.y}`).join(' ');
  const stroke = biasColor(bias);
  return `<polygon points="${coords}" fill="${biasFill(bias, opacity)}" stroke="${stroke}" stroke-width="1.5" opacity="0.95"/>`;
}

/** Emits a zone polygon only when points pass plot validation. */
export function safeZonePolygon(
  points: PixelPoint[],
  bias: SvgBias,
  plotRect: PlotRect,
  opacity = 0.2,
): string {
  if (!isValidZonePolygon(points, plotRect)) {
    return '';
  }
  return zonePolygon(points, bias, opacity);
}

/** Swing marker. */
export function swingMarker(
  point: PixelPoint,
  bias: SvgBias,
  radius = 5,
): string {
  const color = biasColor(bias);
  return `<circle cx="${point.x}" cy="${point.y}" r="${radius}" fill="${color}" stroke="#111827" stroke-width="1"/>`;
}

/** Projection path. */
export function projectionPath(points: PixelPoint[], bias: SvgBias): string {
  if (points.length < 2) return '';
  const color = biasColor(bias);
  const coords = points.map((p) => `${p.x},${p.y}`).join(' ');
  const last = points[points.length - 1];
  const prev = points[points.length - 2];
  const angle = Math.atan2(last.y - prev.y, last.x - prev.x);
  const arrow = 10;
  const ax1 = last.x - arrow * Math.cos(angle - Math.PI / 6);
  const ay1 = last.y - arrow * Math.sin(angle - Math.PI / 6);
  const ax2 = last.x - arrow * Math.cos(angle + Math.PI / 6);
  const ay2 = last.y - arrow * Math.sin(angle + Math.PI / 6);
  return `
    <polyline points="${coords}" fill="none" stroke="${color}" stroke-width="2.5" filter="url(#richGlow)"/>
    <polygon points="${last.x},${last.y} ${ax1},${ay1} ${ax2},${ay2}" fill="${color}"/>
  `;
}

/** Wrap svg document. */
export function wrapSvgDocument(
  width: number,
  height: number,
  body: string,
): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    ${svgGlowDefs()}
    ${body}
  </svg>`;
}

/** Default legend items. */
export function defaultLegendItems(bias: SvgBias): LegendItem[] {
  const patternColor = biasColor(bias);
  return [
    { label: `${bias.toUpperCase()} PATTERN`, color: patternColor },
    {
      label: 'INVALIDATION LEVEL',
      color: PATTERN_INVALIDATION_COLOR,
      dash: '6 4',
    },
    { label: 'TARGETS', color: PATTERN_TARGET_COLOR, dash: '6 4' },
  ];
}
