// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Global image-edit service for pattern illustration (NVIDIA NIM, `OpenAI`, custom).

use crate::{LlmError, format_provider_http_error};
use base64::Engine;
use reqwest::multipart::{Form, Part};
use serde::Deserialize;

const OPENAI_IMAGES_EDITS_PATH: &str = "/images/edits";

const DEFAULT_NVIDIA_BASE_URL: &str = "https://integrate.api.nvidia.com/v1";
const DEFAULT_OPENAI_BASE_URL: &str = "https://api.openai.com/v1";
const DEFAULT_NVIDIA_MODEL: &str = "qwen/qwen-image-edit-2511";
const DEFAULT_OPENAI_MODEL: &str = "gpt-image-1";

/// Resolved HTTP credentials for an illustration edit request.
#[derive(Clone)]
pub struct IllustrationApiConfig {
    pub api_key: String,
    pub base_url: String,
}

/// Server-wide illustration service (decoupled from chat LLM provider).
#[derive(Clone)]
pub struct GlobalIllustrationConfig {
    pub backend_id: String,
    pub api: IllustrationApiConfig,
    pub model: String,
    pub label: String,
}

/// Parameters for a chart image edit call.
pub struct IllustrationEditParams<'a> {
    pub backend_id: &'a str,
    pub api: IllustrationApiConfig,
    pub model: &'a str,
    pub image_png: &'a [u8],
    pub prompt: &'a str,
}

#[derive(Debug, Deserialize)]
struct OpenAiImageDataEntry {
    b64_json: Option<String>,
}

#[derive(Debug, Deserialize)]
struct OpenAiImageEditResponse {
    data: Option<Vec<OpenAiImageDataEntry>>,
}

fn env_non_empty(key: &str) -> Option<String> {
    std::env::var(key)
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

fn illustration_backend_preference() -> Option<String> {
    env_non_empty("ILLUSTRATION_BACKEND").map(|s| s.to_ascii_lowercase())
}

fn illustration_quality() -> String {
    env_non_empty("ILLUSTRATION_QUALITY").unwrap_or_else(|| "medium".to_string())
}

fn illustration_size() -> String {
    env_non_empty("ILLUSTRATION_SIZE").unwrap_or_else(|| "auto".to_string())
}

/// Default illustration model id from env (backend-specific fallback when unset).
#[must_use]
pub fn default_illustration_model() -> String {
    env_non_empty("ILLUSTRATION_MODEL").unwrap_or_else(|| {
        if illustration_backend_preference().as_deref() == Some("openai") {
            DEFAULT_OPENAI_MODEL.to_string()
        } else {
            DEFAULT_NVIDIA_MODEL.to_string()
        }
    })
}

fn model_label(model_id: &str) -> String {
    if model_id.contains("qwen") && model_id.contains("image-edit") {
        "Qwen Image Edit".to_string()
    } else if model_id.contains("gpt-image") {
        "GPT Image 1".to_string()
    } else {
        model_id.to_string()
    }
}

fn nvidia_config() -> Option<GlobalIllustrationConfig> {
    let api_key = env_non_empty("NVIDIA_API_KEY")?;
    let base_url = env_non_empty("NVIDIA_ILLUSTRATION_BASE_URL")
        .unwrap_or_else(|| DEFAULT_NVIDIA_BASE_URL.to_string());
    let model = env_non_empty("ILLUSTRATION_NVIDIA_MODEL")
        .or_else(|| env_non_empty("ILLUSTRATION_MODEL"))
        .unwrap_or_else(|| DEFAULT_NVIDIA_MODEL.to_string());
    Some(GlobalIllustrationConfig {
        backend_id: "nvidia".to_string(),
        api: IllustrationApiConfig { api_key, base_url },
        model: model.clone(),
        label: model_label(&model),
    })
}

fn openai_config() -> Option<GlobalIllustrationConfig> {
    let api_key = env_non_empty("OPENAI_API_KEY")?;
    let base_url = env_non_empty("OPENAI_ILLUSTRATION_BASE_URL")
        .unwrap_or_else(|| DEFAULT_OPENAI_BASE_URL.to_string());
    let model = env_non_empty("ILLUSTRATION_OPENAI_MODEL")
        .or_else(|| env_non_empty("ILLUSTRATION_MODEL"))
        .unwrap_or_else(|| DEFAULT_OPENAI_MODEL.to_string());
    Some(GlobalIllustrationConfig {
        backend_id: "openai".to_string(),
        api: IllustrationApiConfig { api_key, base_url },
        model: model.clone(),
        label: model_label(&model),
    })
}

fn custom_config() -> Option<GlobalIllustrationConfig> {
    let base_url = env_non_empty("ILLUSTRATION_CUSTOM_BASE_URL")?;
    let api_key = env_non_empty("ILLUSTRATION_CUSTOM_API_KEY")?;
    let model = env_non_empty("ILLUSTRATION_CUSTOM_MODEL")
        .or_else(|| env_non_empty("ILLUSTRATION_MODEL"))
        .unwrap_or_else(|| DEFAULT_NVIDIA_MODEL.to_string());
    Some(GlobalIllustrationConfig {
        backend_id: "custom".to_string(),
        api: IllustrationApiConfig { api_key, base_url },
        model: model.clone(),
        label: model_label(&model),
    })
}

/// Resolves the server illustration service from env (`ILLUSTRATION_BACKEND`, API keys, base URLs).
#[must_use]
pub fn resolve_global_illustration_config() -> Option<GlobalIllustrationConfig> {
    match illustration_backend_preference().as_deref() {
        Some("none" | "off" | "disabled") => None,
        Some("nvidia") => nvidia_config(),
        Some("openai") => openai_config(),
        Some("custom") => custom_config(),
        Some(_) | None => nvidia_config()
            .or_else(openai_config)
            .or_else(custom_config),
    }
}

/// True when the server has a configured illustration backend (any chat provider).
#[must_use]
pub fn server_illustration_available() -> bool {
    resolve_global_illustration_config().is_some()
}

/// Model id for illustration: context override if set, else server default.
#[must_use]
pub fn resolve_illustration_model(from_context: Option<&str>) -> String {
    if let Some(s) = from_context {
        let s = s.trim();
        if !s.is_empty() {
            return s.to_string();
        }
    }
    resolve_global_illustration_config().map_or_else(default_illustration_model, |c| c.model)
}

/// Calls the illustration image-edit API and returns PNG bytes.
///
/// # Errors
///
/// Returns `LlmError` when no service is configured or the HTTP request fails.
pub async fn edit_image(params: IllustrationEditParams<'_>) -> Result<Vec<u8>, LlmError> {
    openai_compat_edit_image(params).await
}

async fn openai_compat_edit_image(params: IllustrationEditParams<'_>) -> Result<Vec<u8>, LlmError> {
    let base = params.api.base_url.trim_end_matches('/');
    let url = format!("{base}{OPENAI_IMAGES_EDITS_PATH}");
    let image_part = Part::bytes(params.image_png.to_vec())
        .file_name("chart.png")
        .mime_str("image/png")
        .map_err(|e| LlmError::Provider(e.to_string()))?;
    let form = Form::new()
        .part("image", image_part)
        .text("prompt", params.prompt.to_string())
        .text("model", params.model.to_string())
        .text("n", "1")
        .text("quality", illustration_quality())
        .text("size", illustration_size())
        .text("response_format", "b64_json");
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(120))
        .build()
        .map_err(|e| LlmError::Provider(e.to_string()))?;
    let response = client
        .post(&url)
        .bearer_auth(&params.api.api_key)
        .multipart(form)
        .send()
        .await
        .map_err(|e| LlmError::Provider(e.to_string()))?;
    let status = response.status();
    let text = response
        .text()
        .await
        .map_err(|e| LlmError::Provider(e.to_string()))?;
    if !status.is_success() {
        return Err(format_provider_http_error(params.backend_id, status, &text));
    }
    let parsed: OpenAiImageEditResponse = serde_json::from_str(&text)
        .map_err(|e| LlmError::Provider(format!("Invalid image edit response: {e}")))?;
    let b64 = parsed
        .data
        .and_then(|entries| entries.into_iter().next())
        .and_then(|entry| entry.b64_json)
        .filter(|s| !s.trim().is_empty())
        .ok_or_else(|| LlmError::Provider("Image edit response missing b64_json".to_string()))?;
    base64::engine::general_purpose::STANDARD
        .decode(b64.trim())
        .map_err(|e| LlmError::Provider(format!("Invalid image base64: {e}")))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn model_label_qwen() {
        assert_eq!(model_label("qwen/qwen-image-edit-2511"), "Qwen Image Edit");
    }
}
