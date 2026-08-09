// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! GitHub Models catalog tier → per-request token limits.

use crate::{LlmModelEntry, ModelBilling};
use serde::Deserialize;
use std::collections::HashMap;
use std::sync::LazyLock;

const RATE_LIMITS_JSON: &str = include_str!("../github-models-rate-limits.json");

#[derive(Debug, Clone, Deserialize)]
struct RateLimitsFile {
    plan_note: String,
    tiers: HashMap<String, TierLimits>,
    #[serde(default)]
    tier_aliases: HashMap<String, String>,
}

#[derive(Debug, Clone, Deserialize)]
struct TierLimits {
    requests_per_minute: u32,
    requests_per_day: u32,
    max_input_tokens_per_request: u32,
    max_output_tokens_per_request: u32,
}

static RATE_LIMITS: LazyLock<RateLimitsFile> = LazyLock::new(|| {
    serde_json::from_str(RATE_LIMITS_JSON).expect("github-models-rate-limits.json")
});

fn normalize_tier_key(tier: &str) -> Option<String> {
    let trimmed = tier.trim();
    if trimmed.is_empty() {
        return None;
    }
    if let Some(alias) = RATE_LIMITS.tier_aliases.get(trimmed) {
        return Some(alias.clone());
    }
    let lower = trimmed.to_ascii_lowercase();
    if RATE_LIMITS.tiers.contains_key(&lower) {
        return Some(lower);
    }
    let slug = lower
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
        .collect::<String>()
        .split('_')
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join("_");
    if RATE_LIMITS.tiers.contains_key(&slug) {
        return Some(slug);
    }
    None
}

fn format_token_count(n: u32) -> String {
    if n >= 1_000_000 && n.is_multiple_of(1_000_000) {
        format!("{}M", n / 1_000_000)
    } else if n >= 1_000 && n.is_multiple_of(1_000) {
        format!("{}k", n / 1_000)
    } else {
        n.to_string()
    }
}

fn format_github_tier_summary(
    tier: &str,
    catalog_in: Option<u32>,
    catalog_out: Option<u32>,
) -> Option<String> {
    let key = normalize_tier_key(tier)?;
    let limits = RATE_LIMITS.tiers.get(&key)?;
    let in_tokens = catalog_in.map_or(limits.max_input_tokens_per_request, |c| {
        c.min(limits.max_input_tokens_per_request)
    });
    let out_tokens = limits.max_output_tokens_per_request;
    let out_display = if out_tokens == 0 {
        catalog_out.map_or_else(|| "n/a".to_string(), format_token_count)
    } else {
        catalog_out.map_or_else(|| format_token_count(out_tokens), format_token_count)
    };
    let plan_label = "Copilot plan limits vary";
    Some(format!(
        "Tier: {} · {} req/min · {} req/day · {} in / {} out ({}; {})",
        tier.trim(),
        limits.requests_per_minute,
        limits.requests_per_day,
        format_token_count(in_tokens),
        out_display,
        plan_label,
        RATE_LIMITS.plan_note
    ))
}

fn format_billing_summary(billing: ModelBilling) -> String {
    match billing {
        ModelBilling::Free => "Billing: free".to_string(),
        ModelBilling::Paid => "Billing: paid".to_string(),
    }
}

fn format_token_only_summary(max_in: Option<u32>, max_out: Option<u32>) -> Option<String> {
    match (max_in, max_out) {
        (Some(i), Some(o)) => Some(format!(
            "Context: {} in / {} out tokens",
            format_token_count(i),
            format_token_count(o)
        )),
        (Some(i), None) => Some(format!("Context: {} in tokens", format_token_count(i))),
        (None, Some(o)) => Some(format!("Context: {} out tokens", format_token_count(o))),
        (None, None) => None,
    }
}

/// Infers GitHub catalog rate-limit tier from a model id when tier metadata is unavailable.
#[must_use]
pub fn github_infer_rate_limit_tier_for_model(model_id: &str) -> Option<&'static str> {
    let lower = model_id.to_ascii_lowercase();
    if lower.contains("embed") {
        return Some("embedding");
    }
    if lower.contains("o1-preview") || lower.contains("o1_preview") {
        return Some("o1_preview");
    }
    let o_mini = (lower.contains("o1")
        || lower.contains("o3")
        || lower.contains("o4")
        || lower.contains("gpt-5"))
        && (lower.contains("mini") || lower.contains("nano") || lower.contains("-chat"));
    if o_mini {
        return Some("o_mini_series");
    }
    if lower.contains("o1")
        || lower.contains("o3")
        || lower.contains("o4")
        || lower.contains("gpt-5")
    {
        return Some("o_series");
    }
    None
}

/// Max input tokens per request for a GitHub catalog tier slug, or low-tier default.
#[must_use]
pub fn github_max_input_tokens_for_tier(tier: Option<&str>) -> u32 {
    tier.and_then(normalize_tier_key)
        .and_then(|key| {
            RATE_LIMITS
                .tiers
                .get(&key)
                .map(|t| t.max_input_tokens_per_request)
        })
        .unwrap_or_else(github_low_tier_max_input_tokens)
}

/// Default GitHub low-tier max input tokens per request.
#[must_use]
pub fn github_low_tier_max_input_tokens() -> u32 {
    RATE_LIMITS
        .tiers
        .get("low")
        .map_or(8000, |t| t.max_input_tokens_per_request)
}

/// Returns a one-line quota summary for model list tooltips when metadata is available.
#[must_use]
pub fn quota_summary_for_model(provider_id: &str, entry: &LlmModelEntry) -> Option<String> {
    if provider_id == "github"
        && let Some(tier) = entry.rate_limit_tier.as_deref()
        && let Some(summary) =
            format_github_tier_summary(tier, entry.max_input_tokens, entry.max_output_tokens)
    {
        return Some(summary);
    }
    if let Some(billing) = entry.billing {
        return Some(format_billing_summary(billing));
    }
    format_token_only_summary(entry.max_input_tokens, entry.max_output_tokens)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ModelCapabilities;

    #[test]
    fn resolves_low_tier_summary() {
        let summary = format_github_tier_summary("Low", None, None).expect("low tier");
        assert!(summary.contains("Tier: Low"));
        assert!(summary.contains("15 req/min"));
        assert!(summary.contains("150 req/day"));
        assert!(summary.contains("Copilot plan limits vary"));
    }

    #[test]
    fn resolves_high_tier_summary() {
        let summary =
            format_github_tier_summary("High", Some(128_000), Some(16_384)).expect("high tier");
        assert!(summary.contains("10 req/min"));
        assert!(summary.contains("50 req/day"));
        assert!(summary.contains("8k in"));
        assert!(summary.contains("16384 out"));
    }

    #[test]
    fn quota_summary_github_uses_tier() {
        let entry = LlmModelEntry {
            id: "openai/gpt-4o".into(),
            label: "GPT-4o".into(),
            capabilities: Some(ModelCapabilities::default()),
            max_input_tokens: Some(128_000),
            max_output_tokens: Some(16_384),
            billing: None,
            rate_limit_tier: Some("High".into()),
        };
        let summary = quota_summary_for_model("github", &entry).expect("summary");
        assert!(summary.contains("Tier: High"));
    }

    #[test]
    fn infers_o_series_from_model_id() {
        assert_eq!(
            github_infer_rate_limit_tier_for_model("openai/o3"),
            Some("o_series")
        );
    }

    #[test]
    fn infers_o_mini_series_from_model_id() {
        assert_eq!(
            github_infer_rate_limit_tier_for_model("openai/o3-mini"),
            Some("o_mini_series")
        );
    }

    #[test]
    fn infers_embedding_from_model_id() {
        assert_eq!(
            github_infer_rate_limit_tier_for_model("openai/text-embedding-3-small"),
            Some("embedding")
        );
    }

    #[test]
    fn quota_summary_billing_when_no_github_tier() {
        let entry = LlmModelEntry {
            id: "x".into(),
            label: "X".into(),
            capabilities: None,
            max_input_tokens: None,
            max_output_tokens: None,
            billing: Some(ModelBilling::Free),
            rate_limit_tier: None,
        };
        assert_eq!(
            quota_summary_for_model("openrouter", &entry).as_deref(),
            Some("Billing: free")
        );
    }
}
