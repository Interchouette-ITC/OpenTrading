// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Static Z.ai model catalog loaded from embedded JSON.

use crate::{LlmError, LlmModelEntry, ModelBilling, ModelCapabilities};
use serde::Deserialize;
use std::collections::HashMap;
use std::sync::LazyLock;

const ZAI_MODELS_JSON: &str = include_str!("../llm-zai-models.json");

#[derive(Deserialize)]
struct ZaiModelsFile {
    zai: Vec<ZaiModelRow>,
    #[serde(rename = "zai-pro")]
    zai_pro: Vec<ZaiModelRow>,
}

#[derive(Deserialize)]
struct ZaiModelRow {
    id: String,
    label: String,
    capabilities: ModelCapabilities,
    #[serde(default)]
    billing: Option<ModelBilling>,
}

static ZAI_MODELS: LazyLock<HashMap<&'static str, Vec<LlmModelEntry>>> =
    LazyLock::new(load_zai_models);

fn load_zai_models() -> HashMap<&'static str, Vec<LlmModelEntry>> {
    let parsed: ZaiModelsFile = serde_json::from_str(ZAI_MODELS_JSON)
        .unwrap_or_else(|e| panic!("invalid llm-zai-models.json: {e}"));
    HashMap::from([
        ("zai", rows_to_entries(parsed.zai)),
        ("zai-pro", rows_to_entries(parsed.zai_pro)),
    ])
}

fn rows_to_entries(rows: Vec<ZaiModelRow>) -> Vec<LlmModelEntry> {
    rows.into_iter()
        .map(|row| LlmModelEntry {
            id: row.id,
            label: row.label,
            capabilities: Some(row.capabilities),
            max_input_tokens: None,
            max_output_tokens: None,
            billing: row.billing,
            rate_limit_tier: None,
        })
        .collect()
}

/// Returns the static model list for a Z.ai catalog provider id.
///
/// # Errors
///
/// Returns `LlmError` when `provider_id` is not `zai` or `zai-pro`.
pub fn list_zai_models(provider_id: &str) -> Result<Vec<LlmModelEntry>, LlmError> {
    ZAI_MODELS
        .get(provider_id)
        .cloned()
        .ok_or_else(|| LlmError::Provider(format!("Unknown Z.ai provider id: {provider_id}")))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn zai_free_tier_lists_flash_models() {
        let models = list_zai_models("zai").unwrap();
        assert_eq!(models.len(), 3);
        assert!(models.iter().any(|m| m.id == "glm-4.7-flash"));
        assert!(models.iter().all(|m| m.billing == Some(ModelBilling::Free)));
    }

    #[test]
    fn zai_pro_lists_flagship_models() {
        let models = list_zai_models("zai-pro").unwrap();
        assert!(models.iter().any(|m| m.id == "glm-5.2"));
        assert!(models.iter().all(|m| m.billing == Some(ModelBilling::Paid)));
    }
}
