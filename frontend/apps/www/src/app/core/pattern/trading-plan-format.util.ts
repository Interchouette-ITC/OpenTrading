// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

export interface TradingPlanFields {
  direction: string;
  entry: string;
  targets: string[];
  invalidation: string;
  timing: string;
}

/** Builds markdown prose with bold field labels for saved-plan display. */
export function formatTradingPlanProseMarkdown(
  plan: TradingPlanFields,
): string {
  const targets = plan.targets
    .map((t) => String(t).trim())
    .filter((t) => t.length > 0);
  const lines = [
    `**Direction:** ${plan.direction.trim()}`,
    `**Entry:** ${plan.entry.trim()}`,
  ];
  if (targets.length > 0) {
    lines.push('**Targets:**');
    for (const target of targets) {
      lines.push(`- ${target}`);
    }
  }
  lines.push(`**Invalidation:** ${plan.invalidation.trim()}`);
  lines.push(`**Timing:** ${plan.timing.trim()}`);
  return lines.join('\n');
}

/** Builds a fenced JSON block for syntax highlighting in chat message body. */
export function formatTradingPlanJsonFence(plan: TradingPlanFields): string {
  const payload = {
    direction: plan.direction.trim(),
    entry: plan.entry.trim(),
    targets: plan.targets
      .map((t) => String(t).trim())
      .filter((t) => t.length > 0),
    invalidation: plan.invalidation.trim(),
    timing: plan.timing.trim(),
  };
  return `\`\`\`json\n${JSON.stringify(payload, null, 2)}\n\`\`\``;
}
