// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Embedded LLM model catalog (`llm-models-catalog.json`) for capability lookup at chat time.

use crate::LlmModelEntry;
use serde::Deserialize;
use std::collections::HashMap;
use std::sync::LazyLock;

const CATALOG_JSON: &str = include_str!("../llm-models-catalog.json");

#[derive(Debug, Deserialize)]
struct CatalogFile {
    providers: HashMap<String, CatalogProvider>,
}

#[derive(Debug, Deserialize)]
struct CatalogProvider {
    models: Vec<LlmModelEntry>,
}

static MODEL_TOOLS: LazyLock<HashMap<String, HashMap<String, bool>>> =
    LazyLock::new(load_model_tools);

fn load_model_tools() -> HashMap<String, HashMap<String, bool>> {
    let parsed: CatalogFile = serde_json::from_str(CATALOG_JSON)
        .unwrap_or_else(|e| panic!("invalid llm-models-catalog.json: {e}"));
    parsed
        .providers
        .into_iter()
        .map(|(provider, entry)| {
            let models = entry
                .models
                .into_iter()
                .map(|m| {
                    let tools = m.capabilities.as_ref().is_some_and(|c| c.tools);
                    (m.id, tools)
                })
                .collect();
            (provider, models)
        })
        .collect()
}

/// Returns `capabilities.tools` from the embedded catalog when the model is listed.
#[must_use]
pub fn catalog_model_supports_tools(provider_id: &str, model_id: &str) -> Option<bool> {
    let provider = crate::normalize_provider_id(provider_id);
    MODEL_TOOLS
        .get(provider.as_str())
        .and_then(|models| models.get(model_id).copied())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn github_cohere_command_a_has_no_tools() {
        assert_eq!(
            catalog_model_supports_tools("github", "cohere/cohere-command-a"),
            Some(false)
        );
    }

    #[test]
    fn github_deepseek_r1_has_tools() {
        assert_eq!(
            catalog_model_supports_tools("github", "deepseek/deepseek-r1"),
            Some(true)
        );
    }

    #[test]
    fn unknown_github_model_not_in_catalog() {
        assert_eq!(
            catalog_model_supports_tools("github", "nonexistent/model-xyz"),
            None
        );
    }
}
