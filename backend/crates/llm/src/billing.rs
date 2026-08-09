// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Per-model billing hints for provider model lists.

use crate::providers::catalog::get_provider_spec;
use serde::{Deserialize, Serialize};

/// Whether a model is known to be free or paid.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ModelBilling {
    Free,
    Paid,
}

/// Returns billing for a provider model, using `parsed` when set.
#[must_use]
pub fn resolve_model_billing(
    provider_id: &str,
    model_id: &str,
    parsed: Option<ModelBilling>,
) -> Option<ModelBilling> {
    if let Some(billing) = parsed {
        return Some(billing);
    }
    let spec = get_provider_spec(provider_id)?;
    match spec.group {
        "paid" => Some(ModelBilling::Paid),
        "local" => Some(ModelBilling::Free),
        "free" if provider_id == "openrouter" => {
            model_id.ends_with(":free").then_some(ModelBilling::Free)
        }
        "free" if provider_id != "gemini" => Some(ModelBilling::Free),
        _ => None,
    }
}

/// Derives billing from an `OpenRouter` catalog row.
#[must_use]
pub fn openrouter_billing_from_pricing(
    model_id: &str,
    prompt: &str,
    completion: &str,
) -> Option<ModelBilling> {
    if model_id.ends_with(":free") {
        return Some(ModelBilling::Free);
    }
    let prompt_cost = prompt.parse::<f64>().unwrap_or(0.0);
    let completion_cost = completion.parse::<f64>().unwrap_or(0.0);
    if prompt_cost > 0.0 || completion_cost > 0.0 {
        Some(ModelBilling::Paid)
    } else {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolve_paid_provider_as_paid() {
        assert_eq!(
            resolve_model_billing("openai", "gpt-4o", None),
            Some(ModelBilling::Paid)
        );
    }

    #[test]
    fn resolve_groq_as_free() {
        assert_eq!(
            resolve_model_billing("groq", "llama-3.3-70b", None),
            Some(ModelBilling::Free)
        );
    }

    #[test]
    fn resolve_openrouter_free_suffix() {
        assert_eq!(
            resolve_model_billing("openrouter", "meta-llama/llama-3.3-70b-instruct:free", None),
            Some(ModelBilling::Free)
        );
    }

    #[test]
    fn openrouter_pricing_marks_nonzero_as_paid() {
        assert_eq!(
            openrouter_billing_from_pricing("anthropic/claude-sonnet-4", "0.000003", "0.000015"),
            Some(ModelBilling::Paid)
        );
    }

    #[test]
    fn openrouter_zero_pricing_without_free_suffix_is_unknown() {
        assert_eq!(
            openrouter_billing_from_pricing("openrouter/owl-alpha", "0", "0"),
            None
        );
    }
}
