// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Google Gemini API client.

use crate::{
    ChatStream, ChatStreamItem, LlmClient, LlmError, LlmMessage, LlmModelEntry, LlmResponse,
    LlmRole, LlmToolCall, LlmToolDef, ModelCapabilities, format_provider_http_error,
    providers::catalog::get_provider_spec,
};
use futures_util::StreamExt;
use reqwest::Client;
use serde::Deserialize;
use std::pin::pin;
use tokio_stream::wrappers::ReceiverStream;

const STREAM_BUFFER: usize = 16;

/// Gemini chat client using the Generative Language API.
pub struct GeminiClient {
    client: Client,
    api_key: String,
    base_url: String,
}

impl GeminiClient {
    #[must_use]
    pub fn new(api_key: String) -> Self {
        let base_url =
            get_provider_spec("gemini").map_or(String::new(), |s| s.default_base_url.to_string());
        Self {
            client: Client::new(),
            api_key,
            base_url,
        }
    }

    fn models_url(&self) -> String {
        format!("{}/models", self.base_url)
    }

    fn generate_url(&self, model: &str, stream: bool) -> String {
        let action = if stream {
            "streamGenerateContent"
        } else {
            "generateContent"
        };
        let sep = if stream { "&" } else { "?" };
        let alt = if stream { "?alt=sse" } else { "" };
        format!(
            "{}/models/{model}:{action}{alt}{sep}key={}",
            self.base_url, self.api_key
        )
    }
}

#[derive(Deserialize)]
struct GeminiModelsList {
    models: Option<Vec<GeminiModelRow>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct GeminiModelRow {
    name: String,
    #[serde(default)]
    supported_generation_methods: Option<Vec<String>>,
}

#[derive(Deserialize)]
struct GeminiResponse {
    candidates: Option<Vec<GeminiCandidate>>,
}

#[derive(Deserialize)]
struct GeminiCandidate {
    content: Option<GeminiContent>,
    finish_reason: Option<String>,
}

#[derive(Deserialize)]
struct GeminiContent {
    parts: Option<Vec<GeminiPart>>,
}

#[derive(Deserialize)]
struct GeminiPart {
    text: Option<String>,
    #[serde(default)]
    function_call: Option<GeminiFunctionCall>,
}

#[derive(Deserialize)]
struct GeminiFunctionCall {
    name: String,
    args: serde_json::Value,
}

#[derive(Deserialize)]
struct GeminiStreamWrapper {
    candidates: Option<Vec<GeminiCandidate>>,
}

fn gemini_model_id_from_name(name: &str) -> String {
    name.strip_prefix("models/").unwrap_or(name).to_string()
}

fn build_gemini_body(messages: &[LlmMessage], tools: Option<&[LlmToolDef]>) -> serde_json::Value {
    let mut system_parts: Vec<String> = Vec::new();
    let mut contents: Vec<serde_json::Value> = Vec::new();

    for m in messages {
        match m.role {
            LlmRole::System => system_parts.push(m.content.clone()),
            LlmRole::User => {
                let mut parts = vec![serde_json::json!({ "text": m.content })];
                if let Some(images) = m.images.as_ref() {
                    for b64 in &images.base64 {
                        parts.push(serde_json::json!({
                            "inline_data": {
                                "mime_type": "image/png",
                                "data": b64,
                            }
                        }));
                    }
                }
                contents.push(serde_json::json!({
                    "role": "user",
                    "parts": parts,
                }));
            }
            LlmRole::Assistant => {
                let mut parts: Vec<serde_json::Value> = Vec::new();
                if !m.content.is_empty() {
                    parts.push(serde_json::json!({ "text": m.content }));
                }
                if let Some(ref tcs) = m.tool_calls {
                    for tc in tcs {
                        let args: serde_json::Value = serde_json::from_str(&tc.arguments)
                            .unwrap_or_else(|_| serde_json::json!({}));
                        parts.push(serde_json::json!({
                            "functionCall": {
                                "name": tc.name,
                                "args": args,
                            }
                        }));
                    }
                }
                contents.push(serde_json::json!({
                    "role": "model",
                    "parts": parts,
                }));
            }
            LlmRole::Tool => {
                let name = m.tool_call_id.clone().unwrap_or_default();
                let response: serde_json::Value = serde_json::from_str(&m.content)
                    .unwrap_or_else(|_| serde_json::json!({ "result": m.content }));
                contents.push(serde_json::json!({
                    "role": "user",
                    "parts": [{
                        "functionResponse": {
                            "name": name,
                            "response": response,
                        }
                    }],
                }));
            }
        }
    }

    let mut body = serde_json::json!({ "contents": contents });
    if !system_parts.is_empty() {
        body["systemInstruction"] = serde_json::json!({
            "parts": [{ "text": system_parts.join("\n\n") }],
        });
    }
    if let Some(tools_ref) = tools {
        let declarations: Vec<serde_json::Value> = tools_ref
            .iter()
            .map(|t| {
                serde_json::json!({
                    "name": t.name,
                    "description": t.description,
                    "parameters": t.parameters,
                })
            })
            .collect();
        body["tools"] = serde_json::json!([{ "functionDeclarations": declarations }]);
    }
    body
}

fn parse_gemini_response(text: &str) -> Result<LlmResponse, LlmError> {
    let parsed: GeminiResponse = serde_json::from_str(text)?;
    let candidate = parsed
        .candidates
        .and_then(|c| c.into_iter().next())
        .ok_or_else(|| LlmError::Provider("gemini: no candidates".to_string()))?;
    let content = candidate
        .content
        .ok_or_else(|| LlmError::Provider("gemini: missing content".to_string()))?;
    let parts = content.parts.unwrap_or_default();
    let mut text_content = String::new();
    let mut tool_calls: Vec<LlmToolCall> = Vec::new();
    for part in parts {
        if let Some(t) = part.text {
            text_content.push_str(&t);
        }
        if let Some(fc) = part.function_call {
            let arguments = serde_json::to_string(&fc.args).unwrap_or_else(|_| "{}".to_string());
            tool_calls.push(LlmToolCall {
                id: format!("call_{}", fc.name),
                name: fc.name,
                arguments,
            });
        }
    }
    let tool_calls = if tool_calls.is_empty() {
        None
    } else {
        Some(tool_calls)
    };
    Ok(LlmResponse {
        message: LlmMessage {
            role: LlmRole::Assistant,
            content: text_content,
            images: None,
            tool_calls,
            tool_call_id: None,
        },
        finish_reason: candidate
            .finish_reason
            .unwrap_or_else(|| "STOP".to_string()),
        usage: None,
    })
}

#[async_trait::async_trait]
impl LlmClient for GeminiClient {
    fn provider_id(&self) -> &'static str {
        "gemini"
    }

    async fn chat(
        &self,
        messages: &[LlmMessage],
        tools: Option<&[LlmToolDef]>,
        model: &str,
    ) -> Result<LlmResponse, LlmError> {
        let body = build_gemini_body(messages, tools);
        let url = self.generate_url(model, false);
        let res = self
            .client
            .post(url)
            .header("Content-Type", "application/json")
            .json(&body)
            .send()
            .await?;
        let status = res.status();
        let text = res.text().await?;
        if !status.is_success() {
            return Err(format_provider_http_error("gemini", status, &text));
        }
        parse_gemini_response(&text)
    }

    fn chat_stream(&self, messages: &[LlmMessage], model: &str) -> Option<ChatStream> {
        let client = self.client.clone();
        let url = self.generate_url(model, true);
        let body = build_gemini_body(messages, None);
        let (tx, rx) =
            tokio::sync::mpsc::channel::<Result<ChatStreamItem, LlmError>>(STREAM_BUFFER);

        tokio::spawn(async move {
            let res = match client
                .post(url)
                .header("Content-Type", "application/json")
                .json(&body)
                .send()
                .await
            {
                Ok(r) => r,
                Err(e) => {
                    let _ = tx.send(Err(LlmError::Request(e))).await;
                    return;
                }
            };
            if !res.status().is_success() {
                let status = res.status();
                let text = res.text().await.unwrap_or_default();
                let _ = tx
                    .send(Err(format_provider_http_error("gemini", status, &text)))
                    .await;
                return;
            }
            let mut stream = pin!(res.bytes_stream());
            let mut buf = Vec::new();
            while let Some(chunk) = stream.as_mut().next().await {
                match chunk {
                    Ok(bytes) => {
                        buf.extend(&bytes);
                        while let Some(i) = buf.iter().position(|&b| b == b'\n') {
                            let line: Vec<u8> = buf.drain(..=i).collect();
                            let line =
                                String::from_utf8_lossy(&line[..line.len().saturating_sub(1)]);
                            let line = line.trim();
                            if line.is_empty() || line == "data: [DONE]" {
                                continue;
                            }
                            let payload = line.strip_prefix("data: ").unwrap_or(line);
                            if let Ok(parsed) = serde_json::from_str::<GeminiStreamWrapper>(payload)
                                && let Some(candidates) = parsed.candidates
                            {
                                for candidate in candidates {
                                    if let Some(content) = candidate.content
                                        && let Some(parts) = content.parts
                                    {
                                        for part in parts {
                                            if let Some(text) = part.text
                                                && !text.is_empty()
                                                && tx
                                                    .send(Ok(ChatStreamItem::Content(text)))
                                                    .await
                                                    .is_err()
                                            {
                                                return;
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                    Err(e) => {
                        let _ = tx.send(Err(LlmError::Request(e))).await;
                        return;
                    }
                }
            }
        });

        Some(Box::pin(ReceiverStream::new(rx)))
    }

    async fn list_models(&self) -> Result<Vec<LlmModelEntry>, LlmError> {
        let url = format!("{}?key={}", self.models_url(), self.api_key);
        let res = self.client.get(url).send().await?;
        let status = res.status();
        let text = res.text().await?;
        if !status.is_success() {
            return Err(format_provider_http_error("gemini", status, &text));
        }
        let parsed: GeminiModelsList = serde_json::from_str(&text)?;
        let mut models: Vec<LlmModelEntry> = parsed
            .models
            .unwrap_or_default()
            .into_iter()
            .filter(|m| {
                m.supported_generation_methods
                    .as_ref()
                    .is_some_and(|methods| methods.iter().any(|s| s == "generateContent"))
            })
            .map(|m| {
                let id = gemini_model_id_from_name(&m.name);
                let vision = id.contains("flash") || id.contains("pro") || id.contains("vision");
                LlmModelEntry {
                    label: id.replace('-', " "),
                    id,
                    capabilities: Some(ModelCapabilities {
                        chat: true,
                        vision,
                        tools: true,
                    }),
                    max_input_tokens: None,
                    max_output_tokens: None,
                    billing: None,
                    rate_limit_tier: None,
                }
            })
            .collect();
        models.sort_by(|a, b| a.id.cmp(&b.id));
        Ok(models)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::LlmMessage;

    #[test]
    fn build_gemini_body_maps_system_and_user() {
        let messages = vec![
            LlmMessage::system("You are helpful"),
            LlmMessage::user("Hi"),
        ];
        let body = build_gemini_body(&messages, None);
        assert_eq!(
            body["systemInstruction"]["parts"][0]["text"],
            "You are helpful"
        );
        assert_eq!(body["contents"][0]["role"], "user");
        assert_eq!(body["contents"][0]["parts"][0]["text"], "Hi");
    }

    #[test]
    fn gemini_model_id_strips_prefix() {
        assert_eq!(
            gemini_model_id_from_name("models/gemini-2.5-flash"),
            "gemini-2.5-flash"
        );
    }

    #[test]
    fn gemini_models_list_parses_supported_generation_methods() {
        let json = r#"{
            "models": [{
                "name": "models/gemini-2.5-flash",
                "supportedGenerationMethods": ["generateContent", "countTokens"]
            }]
        }"#;
        let parsed: GeminiModelsList = serde_json::from_str(json).expect("parse models list");
        let models = parsed.models.expect("models array");
        let methods = models
            .first()
            .and_then(|row| row.supported_generation_methods.as_ref())
            .expect("supported generation methods");
        assert!(methods.iter().any(|i| i == "generateContent"));
    }
}
