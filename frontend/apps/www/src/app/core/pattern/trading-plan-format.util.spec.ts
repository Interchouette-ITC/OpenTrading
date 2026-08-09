// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  formatTradingPlanJsonFence,
  formatTradingPlanProseMarkdown,
} from './trading-plan-format.util';

const samplePlan = {
  direction: 'SHORT',
  entry: '$61,200 - $61,500',
  targets: ['$59,500', '$58,000'],
  invalidation: 'Above $62,500',
  timing: 'T1 within 1-2 days',
};

describe('formatTradingPlanProseMarkdown', () => {
  it('renders bold field labels', () => {
    const out = formatTradingPlanProseMarkdown(samplePlan);
    expect(out).toContain('**Direction:** SHORT');
    expect(out).toContain('**Entry:** $61,200 - $61,500');
    expect(out).toContain('**Targets:**');
    expect(out).toContain('- $59,500');
    expect(out).toContain('**Invalidation:** Above $62,500');
    expect(out).toContain('**Timing:** T1 within 1-2 days');
  });
});

describe('formatTradingPlanJsonFence', () => {
  it('wraps plan fields in a fenced json block', () => {
    const out = formatTradingPlanJsonFence(samplePlan);
    expect(out).toContain('```json');
    expect(out).toContain('"direction": "SHORT"');
    expect(out).toContain('```');
  });
});
