// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Builds an `LlmRouter` from resolved credentials and environment.

use crate::{
    AnthropicClient, GeminiClient, LlmRouter, OllamaClient, OpenAiClient, OpenAiCompatibleClient,
    providers::{ProviderKind, catalog::PROVIDER_CATALOG, get_provider_spec},
};
use std::collections::HashMap;
use std::sync::Arc;

/// Resolved credentials for router construction.
#[derive(Debug, Clone, Default)]
pub struct RouterCredentials {
    pub ollama_base_url: String,
    pub openai_api_key: Option<String>,
    pub anthropic_api_key: Option<String>,
    pub provider_keys: HashMap<String, String>,
    pub custom_base_url: Option<String>,
    pub custom_api_key: Option<String>,
}

/// Returns true when server env keys may be used for demo without user BYOK.
#[must_use]
pub fn demo_keys_enabled() -> bool {
    std::env::var("LLM_DEMO_KEYS_ENABLED")
        .is_ok_and(|v| matches!(v.to_lowercase().as_str(), "1" | "true" | "yes"))
}

fn env_key(name: &str) -> Option<String> {
    std::env::var(name)
        .ok()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
}

fn shared_tier_provider_key(creds: &RouterCredentials, provider_id: &str) -> Option<String> {
    let sibling = match provider_id {
        "zai-pro" => "zai",
        "zai" => "zai-pro",
        "mistral-scale" => "mistral",
        "mistral" => "mistral-scale",
        _ => return None,
    };
    creds.provider_keys.get(sibling).and_then(|k| {
        let trimmed = k.trim();
        if trimmed.is_empty() {
            None
        } else {
            Some(trimmed.to_string())
        }
    })
}

fn resolve_api_key(spec_env: &str, provider_id: &str, creds: &RouterCredentials) -> Option<String> {
    if let Some(key) = creds.provider_keys.get(provider_id) {
        let trimmed = key.trim();
        if !trimmed.is_empty() {
            return Some(trimmed.to_string());
        }
    }
    if let Some(key) = shared_tier_provider_key(creds, provider_id) {
        return Some(key);
    }
    if provider_id == "openai"
        && let Some(key) = creds
            .openai_api_key
            .as_ref()
            .filter(|k| !k.trim().is_empty())
    {
        return Some(key.clone());
    }
    if provider_id == "anthropic"
        && let Some(key) = creds
            .anthropic_api_key
            .as_ref()
            .filter(|k| !k.trim().is_empty())
    {
        return Some(key.clone());
    }
    if spec_env.is_empty() {
        return None;
    }
    let always_env = matches!(provider_id, "openai" | "anthropic" | "ollama");
    if always_env || demo_keys_enabled() {
        return env_key(spec_env);
    }
    None
}

/// Builds a router with all configured provider clients.
#[must_use]
pub fn build_router(creds: &RouterCredentials, default_provider: &str) -> LlmRouter {
    let mut builder = LlmRouter::builder().default_provider(default_provider);

    builder = builder.ollama(Arc::new(OllamaClient::new(&creds.ollama_base_url)));

    if let Some(key) = resolve_api_key("OPENAI_API_KEY", "openai", creds) {
        builder = builder.openai(Arc::new(OpenAiClient::new(key)));
    }

    if let Some(key) = resolve_api_key("ANTHROPIC_API_KEY", "anthropic", creds) {
        builder = builder.anthropic(Arc::new(AnthropicClient::new(key)));
    }

    for spec in PROVIDER_CATALOG {
        match spec.kind {
            ProviderKind::OpenAiCompatible if spec.id != "openai" && spec.id != "custom" => {
                if let Some(key) = resolve_api_key(spec.env_api_key, spec.id, creds)
                    && let Some(client) = OpenAiCompatibleClient::for_catalog_provider(spec.id, key)
                {
                    builder = builder.register(spec.id, Arc::new(client));
                }
            }
            ProviderKind::Gemini => {
                if let Some(key) = resolve_api_key(spec.env_api_key, spec.id, creds) {
                    builder = builder.register(spec.id, Arc::new(GeminiClient::new(key)));
                }
            }
            _ => {}
        }
    }

    if let (Some(base), Some(key)) = (&creds.custom_base_url, &creds.custom_api_key) {
        let base = base.trim();
        let key = key.trim();
        if !base.is_empty() && !key.is_empty() {
            let client = OpenAiCompatibleClient::new("custom", key.to_string(), base);
            builder = builder.register("custom", Arc::new(client));
        }
    }

    builder.build()
}

/// Returns whether a provider has credentials configured.
#[must_use]
pub fn provider_has_credentials(provider_id: &str, creds: &RouterCredentials) -> bool {
    let Some(spec) = get_provider_spec(provider_id) else {
        return false;
    };
    match spec.kind {
        ProviderKind::Ollama => true,
        ProviderKind::Anthropic => resolve_api_key(spec.env_api_key, provider_id, creds).is_some(),
        ProviderKind::OpenAiCompatible if provider_id == "custom" => {
            creds
                .custom_base_url
                .as_ref()
                .is_some_and(|u| !u.trim().is_empty())
                && creds
                    .custom_api_key
                    .as_ref()
                    .is_some_and(|k| !k.trim().is_empty())
        }
        ProviderKind::OpenAiCompatible | ProviderKind::Gemini => {
            resolve_api_key(spec.env_api_key, provider_id, creds).is_some()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ollama_always_has_credentials() {
        let creds = RouterCredentials::default();
        assert!(provider_has_credentials("ollama", &creds));
    }

    #[test]
    fn byok_provider_key_enables_groq() {
        let mut creds = RouterCredentials::default();
        creds
            .provider_keys
            .insert("groq".to_string(), "gsk_test".to_string());
        assert!(provider_has_credentials("groq", &creds));
    }

    #[test]
    fn custom_requires_base_and_key() {
        let mut creds = RouterCredentials::default();
        assert!(!provider_has_credentials("custom", &creds));
        creds.custom_base_url = Some("https://example.com/v1".to_string());
        creds.custom_api_key = Some("secret".to_string());
        assert!(provider_has_credentials("custom", &creds));
    }

    #[test]
    fn openai_byok_field_takes_precedence_over_empty_env() {
        let creds = RouterCredentials {
            openai_api_key: Some("sk-user".to_string()),
            ..RouterCredentials::default()
        };
        assert!(provider_has_credentials("openai", &creds));
    }
}
