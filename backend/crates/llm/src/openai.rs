// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! `OpenAI` API client (thin wrapper over OpenAI-compatible client).

use crate::{
    ChatStream, LlmClient, LlmError, LlmMessage, LlmModelEntry, LlmResponse, LlmToolDef,
    openai_compat::OpenAiCompatibleClient, providers::catalog::get_provider_spec,
};

/// `OpenAI` chat client.
pub struct OpenAiClient {
    inner: OpenAiCompatibleClient,
}

impl OpenAiClient {
    #[must_use]
    pub fn new(api_key: String) -> Self {
        let base_url = get_provider_spec("openai").map_or("", |s| s.default_base_url);
        Self {
            inner: OpenAiCompatibleClient::new("openai", api_key, base_url),
        }
    }

    #[must_use]
    pub fn with_base_url(self, base_url: &str) -> Self {
        Self {
            inner: self.inner.with_base_url(base_url),
        }
    }

    /// Lists chat-capable models from the `OpenAI` API.
    ///
    /// # Errors
    ///
    /// Returns `LlmError` when the HTTP request fails or the response is not successful JSON.
    pub async fn list_chat_models(&self) -> Result<Vec<LlmModelEntry>, LlmError> {
        self.inner.list_chat_models().await
    }
}

#[async_trait::async_trait]
impl LlmClient for OpenAiClient {
    fn provider_id(&self) -> &'static str {
        "openai"
    }

    async fn chat(
        &self,
        messages: &[LlmMessage],
        tools: Option<&[LlmToolDef]>,
        model: &str,
    ) -> Result<LlmResponse, LlmError> {
        self.inner.chat(messages, tools, model).await
    }

    fn chat_stream(&self, messages: &[LlmMessage], model: &str) -> Option<ChatStream> {
        self.inner.chat_stream(messages, model)
    }

    async fn list_models(&self) -> Result<Vec<LlmModelEntry>, LlmError> {
        self.inner.list_models().await
    }
}
