// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Anthropic Claude API client.

use crate::{
    ChatStream, ChatStreamItem, LlmClient, LlmError, LlmMessage, LlmModelEntry, LlmResponse,
    LlmRole, LlmToolCall, LlmToolDef,
};
use futures_util::StreamExt;
use reqwest::Client;
use serde::Deserialize;
use std::pin::pin;
use tokio_stream::wrappers::ReceiverStream;

const ANTHROPIC_API_BASE_URL: &str = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_MODELS_URL: &str = "https://api.anthropic.com/v1/models";
const STREAM_BUFFER: usize = 16;

#[derive(Deserialize)]
struct AnthropicModelsList {
    data: Vec<AnthropicModelRow>,
}

#[derive(Deserialize)]
struct AnthropicModelRow {
    id: String,
    display_name: Option<String>,
}

#[derive(Deserialize)]
struct AnthropicStreamEvent {
    #[serde(rename = "type")]
    event_type: String,
    delta: Option<AnthropicStreamDelta>,
}

#[derive(Deserialize)]
struct AnthropicStreamDelta {
    text: Option<String>,
}

const fn anthropic_role(role: LlmRole) -> &'static str {
    match role {
        LlmRole::Assistant => "assistant",
        LlmRole::System | LlmRole::User | LlmRole::Tool => "user",
    }
}

/// Builds Anthropic message content: array of blocks (text, image, `tool_use`, or `tool_result`).
fn build_anthropic_content(m: &LlmMessage) -> serde_json::Value {
    if m.role == LlmRole::Assistant && m.tool_calls.as_ref().is_some_and(|t| !t.is_empty()) {
        let mut parts: Vec<serde_json::Value> = Vec::new();
        if !m.content.is_empty() {
            parts.push(serde_json::json!({ "type": "text", "text": m.content }));
        }
        for tc in m.tool_calls.as_ref().unwrap() {
            let input: serde_json::Value =
                serde_json::from_str(&tc.arguments).unwrap_or_else(|_| serde_json::json!({}));
            parts.push(serde_json::json!({
                "type": "tool_use",
                "id": tc.id,
                "name": tc.name,
                "input": input,
            }));
        }
        return serde_json::Value::Array(parts);
    }
    if m.role == LlmRole::Tool {
        return serde_json::json!([{
            "type": "tool_result",
            "tool_use_id": m.tool_call_id.as_deref().unwrap_or(""),
            "content": m.content,
        }]);
    }
    let has_images = m.images.as_ref().is_some_and(|i| !i.base64.is_empty());
    if has_images {
        let images = m.images.as_ref().unwrap();
        let mut parts: Vec<serde_json::Value> = vec![serde_json::json!({
            "type": "text",
            "text": m.content,
        })];
        for b64 in &images.base64 {
            parts.push(serde_json::json!({
                "type": "image",
                "source": {
                    "type": "base64",
                    "media_type": "image/png",
                    "data": b64,
                },
            }));
        }
        serde_json::Value::Array(parts)
    } else {
        serde_json::json!([{ "type": "text", "text": m.content }])
    }
}

/// Anthropic Claude chat client.
pub struct AnthropicClient {
    client: Client,
    api_key: String,
}

impl AnthropicClient {
    #[must_use]
    pub fn new(api_key: String) -> Self {
        Self {
            client: Client::new(),
            api_key,
        }
    }

    const fn url() -> &'static str {
        ANTHROPIC_API_BASE_URL
    }

    /// Lists models from the Anthropic API.
    ///
    /// # Errors
    ///
    /// Returns `LlmError` when the HTTP request fails or the response is not successful JSON.
    pub async fn list_chat_models(&self) -> Result<Vec<LlmModelEntry>, LlmError> {
        let res = self
            .client
            .get(ANTHROPIC_MODELS_URL)
            .header("x-api-key", &self.api_key)
            .header("anthropic-version", "2023-06-01")
            .send()
            .await?;
        let status = res.status();
        let text = res.text().await?;
        if !status.is_success() {
            return Err(LlmError::Provider(format!("Anthropic {status}: {text}")));
        }
        let parsed: AnthropicModelsList = serde_json::from_str(&text)?;
        let mut models: Vec<LlmModelEntry> = parsed
            .data
            .into_iter()
            .map(|m| {
                let label = m.display_name.unwrap_or_else(|| m.id.clone());
                LlmModelEntry::with_capabilities(m.id, label, None)
            })
            .collect();
        models.sort_by(|a, b| a.id.cmp(&b.id));
        Ok(models)
    }
}

#[derive(Deserialize)]
struct AnthropicContentBlock {
    #[serde(rename = "type")]
    block_type: String,
    text: Option<String>,
    id: Option<String>,
    name: Option<String>,
    input: Option<serde_json::Value>,
}

#[derive(Deserialize)]
struct AnthropicResponse {
    content: Vec<AnthropicContentBlock>,
    stop_reason: Option<String>,
}

fn parse_anthropic_response(parsed: AnthropicResponse) -> LlmResponse {
    let mut text = String::new();
    let mut tool_calls: Option<Vec<LlmToolCall>> = None;
    for block in parsed.content {
        match block.block_type.as_str() {
            "text" => {
                if let Some(t) = block.text {
                    if !text.is_empty() {
                        text.push('\n');
                    }
                    text.push_str(&t);
                }
            }
            "tool_use" => {
                let name = block.name.as_deref().unwrap_or("unknown");
                let id = block.id.unwrap_or_else(|| format!("call_{name}"));
                let name = name.to_string();
                let arguments = block
                    .input
                    .map_or_else(|| "{}".to_string(), |v| v.to_string());
                let vec = tool_calls.get_or_insert_with(Vec::new);
                vec.push(LlmToolCall {
                    id,
                    name,
                    arguments,
                });
            }
            _ => {}
        }
    }
    let tool_calls = if tool_calls.as_ref().is_some_and(Vec::is_empty) {
        None
    } else {
        tool_calls
    };
    LlmResponse {
        message: LlmMessage {
            role: LlmRole::Assistant,
            content: text,
            images: None,
            tool_calls,
            tool_call_id: None,
        },
        finish_reason: parsed.stop_reason.unwrap_or_else(|| "end_turn".to_string()),
        usage: None,
    }
}

#[async_trait::async_trait]
impl LlmClient for AnthropicClient {
    fn provider_id(&self) -> &'static str {
        "anthropic"
    }

    async fn chat(
        &self,
        messages: &[LlmMessage],
        tools: Option<&[LlmToolDef]>,
        model: &str,
    ) -> Result<LlmResponse, LlmError> {
        let system: Option<&str> = messages
            .first()
            .and_then(|m| (m.role == LlmRole::System).then_some(m.content.as_str()));
        let rest: Vec<&LlmMessage> = if system.is_some() {
            messages.iter().skip(1).collect()
        } else {
            messages.iter().collect()
        };
        let messages_json: Vec<serde_json::Value> = rest
            .iter()
            .map(|m| {
                let content = build_anthropic_content(m);
                serde_json::json!({
                    "role": anthropic_role(m.role),
                    "content": content,
                })
            })
            .collect();
        let mut body = serde_json::json!({
            "model": model,
            "max_tokens": 4096,
            "system": system.unwrap_or(""),
            "messages": messages_json,
        });
        if let Some(tools_ref) = tools {
            let tool_defs: Vec<serde_json::Value> = tools_ref
                .iter()
                .map(|t| {
                    serde_json::json!({
                        "name": t.name,
                        "description": t.description,
                        "input_schema": t.parameters,
                    })
                })
                .collect();
            body["tools"] = serde_json::Value::Array(tool_defs);
        }
        let res = self
            .client
            .post(Self::url())
            .header("x-api-key", &self.api_key)
            .header("anthropic-version", "2023-06-01")
            .header("Content-Type", "application/json")
            .json(&body)
            .send()
            .await?;
        let status = res.status();
        let text = res.text().await?;
        if !status.is_success() {
            return Err(LlmError::Provider(format!("Anthropic {status}: {text}")));
        }
        let parsed: AnthropicResponse = serde_json::from_str(&text)?;
        Ok(parse_anthropic_response(parsed))
    }

    fn chat_stream(&self, messages: &[LlmMessage], model: &str) -> Option<ChatStream> {
        let body = build_anthropic_stream_body(messages, model);
        let client = self.client.clone();
        let api_key = self.api_key.clone();
        let (tx, rx) =
            tokio::sync::mpsc::channel::<Result<ChatStreamItem, LlmError>>(STREAM_BUFFER);

        tokio::spawn(async move {
            run_anthropic_stream_request(&client, &api_key, &body, tx).await;
        });

        Some(Box::pin(ReceiverStream::new(rx)))
    }

    async fn list_models(&self) -> Result<Vec<LlmModelEntry>, LlmError> {
        let mut models = self.list_chat_models().await?;
        for m in &mut models {
            m.capabilities = Some(crate::ModelCapabilities {
                chat: true,
                vision: m.id.contains("sonnet") || m.id.contains("opus"),
                tools: true,
            });
        }
        Ok(models)
    }
}

fn build_anthropic_stream_body(messages: &[LlmMessage], model: &str) -> serde_json::Value {
    let system: Option<String> = messages
        .first()
        .and_then(|m| (m.role == LlmRole::System).then(|| m.content.clone()));
    let rest: Vec<LlmMessage> = if system.is_some() {
        messages.iter().skip(1).cloned().collect()
    } else {
        messages.to_vec()
    };
    let messages_json: Vec<serde_json::Value> = rest
        .iter()
        .map(|m| {
            let content = build_anthropic_content(m);
            serde_json::json!({
                "role": anthropic_role(m.role),
                "content": content,
            })
        })
        .collect();
    serde_json::json!({
        "model": model,
        "max_tokens": 4096,
        "stream": true,
        "system": system.unwrap_or_default(),
        "messages": messages_json,
    })
}

async fn run_anthropic_stream_request(
    client: &Client,
    api_key: &str,
    body: &serde_json::Value,
    tx: tokio::sync::mpsc::Sender<Result<ChatStreamItem, LlmError>>,
) {
    let res = match client
        .post(ANTHROPIC_API_BASE_URL)
        .header("x-api-key", api_key)
        .header("anthropic-version", "2023-06-01")
        .header("Content-Type", "application/json")
        .json(body)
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
            .send(Err(LlmError::Provider(format!(
                "Anthropic {status}: {text}"
            ))))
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
                    let line = String::from_utf8_lossy(&line[..line.len().saturating_sub(1)]);
                    let line = line.trim();
                    if line.is_empty() {
                        continue;
                    }
                    let payload = line.strip_prefix("data: ").unwrap_or(line);
                    if let Ok(parsed) = serde_json::from_str::<AnthropicStreamEvent>(payload)
                        && parsed.event_type == "content_block_delta"
                        && let Some(text) =
                            parsed.delta.and_then(|d| d.text).filter(|t| !t.is_empty())
                        && tx.send(Ok(ChatStreamItem::Content(text))).await.is_err()
                    {
                        return;
                    }
                }
            }
            Err(e) => {
                let _ = tx.send(Err(LlmError::Request(e))).await;
                return;
            }
        }
    }
}
