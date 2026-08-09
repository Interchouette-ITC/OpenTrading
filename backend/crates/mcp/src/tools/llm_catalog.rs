// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! LLM provider/model discovery tools (same Rust `/llm/*` endpoints as www).

use rmcp::model::{CallToolResult, ContentBlock, ErrorCode, ErrorData as McpError};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::clients::RustApiClient;

/// No params for `list_llm_providers` / `list_ollama_models`.
#[derive(Serialize, Deserialize, JsonSchema, Default)]
pub struct EmptyLlmParams {}

/// Params for `list_llm_models`.
#[derive(Serialize, Deserialize, JsonSchema)]
pub struct ListLlmModelsParams {
    /// Provider id from `list_llm_providers` (e.g. `ollama`, `openai`, `anthropic`).
    #[schemars(description = "Provider id from list_llm_providers.")]
    pub provider: String,
    #[serde(default)]
    pub openai_api_key: Option<String>,
    #[serde(default)]
    pub anthropic_api_key: Option<String>,
    #[serde(default)]
    pub ollama_base_url: Option<String>,
}

/// Lists LLM providers (`GET /llm/providers`).
///
/// # Errors
/// Returns MCP error when the Rust API is unreachable or returns non-success.
pub async fn list_llm_providers(
    _params: EmptyLlmParams,
    rust_api: &RustApiClient,
) -> Result<CallToolResult, McpError> {
    let value = rust_api.get_json("/llm/providers").await?;
    Ok(CallToolResult::success(vec![ContentBlock::text(
        serde_json::to_string(&value)
            .map_err(|e| McpError::new(ErrorCode(-32603), e.to_string(), None))?,
    )]))
}

/// Lists Ollama tags (`GET /llm/ollama/models`).
///
/// # Errors
/// Returns MCP error when the Rust API is unreachable or returns non-success.
pub async fn list_ollama_models(
    _params: EmptyLlmParams,
    rust_api: &RustApiClient,
) -> Result<CallToolResult, McpError> {
    let value = rust_api.get_json("/llm/ollama/models").await?;
    Ok(CallToolResult::success(vec![ContentBlock::text(
        serde_json::to_string(&value)
            .map_err(|e| McpError::new(ErrorCode(-32603), e.to_string(), None))?,
    )]))
}

/// Lists models for a provider (`POST /llm/{provider}/models`).
///
/// # Errors
/// Returns MCP error when provider is empty or the Rust API fails.
pub async fn list_llm_models(
    params: ListLlmModelsParams,
    rust_api: &RustApiClient,
) -> Result<CallToolResult, McpError> {
    let provider = params.provider.trim();
    if provider.is_empty() {
        return Err(McpError::new(
            ErrorCode(-32602),
            "provider is required",
            None,
        ));
    }
    let body = json!({
        "credentials": {
            "openai_api_key": params.openai_api_key,
            "anthropic_api_key": params.anthropic_api_key,
            "ollama_base_url": params.ollama_base_url,
        }
    });
    let path = format!("/llm/{provider}/models");
    let value = rust_api
        .request_json(reqwest::Method::POST, &path, Some(&body))
        .await?;
    Ok(CallToolResult::success(vec![ContentBlock::text(
        serde_json::to_string(&value)
            .map_err(|e| McpError::new(ErrorCode(-32603), e.to_string(), None))?,
    )]))
}
