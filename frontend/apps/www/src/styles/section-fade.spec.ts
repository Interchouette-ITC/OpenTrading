// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const wwwSrc = join(process.cwd(), 'apps/www/src');

function readWww(rel: string): string {
  return readFileSync(join(wwwSrc, rel), 'utf8');
}

describe('section-fade contract (one fade per section)', () => {
  it('defines shared fade-in duration, easing, and keyframes', () => {
    const scss = readWww('styles/_section-fade.scss');
    expect(scss).toMatch(/\$ot-section-fade-duration:\s*0\.35s/);
    expect(scss).toMatch(/\$ot-section-fade-easing:\s*ease-out/);
    expect(scss).toMatch(/@mixin content/);
    expect(scss).toMatch(/animation:\s*ot-section-fade-in/);
    expect(scss).toMatch(/@keyframes ot-section-fade-in/);
  });

  it('registers keyframes once in global styles', () => {
    const styles = readWww('styles.scss');
    expect(styles).toMatch(/@include section-fade\.keyframes/);
  });

  it('information section fades once on content-inner', () => {
    const scss = readWww('app/components/detail/detail.component.scss');
    expect(scss).toMatch(
      /&__content-inner\s*\{[^}]*@include section-fade\.content/s,
    );
  });

  it('information nested panes do not fade per element', () => {
    const trend = readWww(
      'app/components/trend-chart/trend-chart.component.scss',
    );
    const seasonal = readWww(
      'app/components/seasonal-chart/seasonal-chart.component.scss',
    );
    const performance = readWww(
      'app/components/performance-panel/performance-panel.component.scss',
    );
    expect(trend).not.toMatch(/animation:\s*\S*fade/);
    expect(seasonal).not.toMatch(/animation:\s*\S*fade/);
    expect(performance).not.toMatch(/animation:\s*\S*fade/);
  });

  it('order book section fades once on content-inner', () => {
    const scss = readWww(
      'app/components/order-book-panel/order-book-panel.component.scss',
    );
    expect(scss).toMatch(
      /&__content-inner\s*\{[^}]*@include section-fade\.content/s,
    );
  });

  it('watchlist section fades once via shared mixin', () => {
    const scss = readWww('app/components/watchlist/watchlist.component.scss');
    expect(scss).toMatch(/@include section-fade\.content/);
  });
});
