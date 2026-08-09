// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Ollama client (local models).

use crate::{
    ChatStream, ChatStreamItem, LlmClient, LlmError, LlmMessage, LlmResponse, LlmRole, LlmToolCall,
    LlmToolDef,
};
use futures_util::StreamExt;
use reqwest::Client;
use serde::Deserialize;
use std::pin::pin;
use tokio_stream::wrappers::ReceiverStream;

const PATH_CHAT: &str = "/api/chat";
const STREAM_BUFFER: usize = 16;
const DEFAULT_OLLAMA_NUM_CTX: u32 = 8192;
const DEFAULT_OLLAMA_REQUEST_TIMEOUT_SECS: u64 = 120;

fn ollama_request_timeout() -> std::time::Duration {
    let secs = std::env::var("OLLAMA_REQUEST_TIMEOUT_SECS")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(DEFAULT_OLLAMA_REQUEST_TIMEOUT_SECS);
    std::time::Duration::from_secs(secs.max(15))
}

fn build_ollama_http_client() -> Client {
    Client::builder()
        .timeout(ollama_request_timeout())
        .build()
        .unwrap_or_else(|_| Client::new())
}

fn ollama_num_ctx() -> u32 {
    std::env::var("OLLAMA_NUM_CTX")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(DEFAULT_OLLAMA_NUM_CTX)
}

fn ollama_options_json() -> serde_json::Value {
    serde_json::json!({ "num_ctx": ollama_num_ctx() })
}

/// Builds Ollama message content string (text-only); images are sent via the `images` field.
fn build_ollama_content(m: &LlmMessage) -> String {
    m.content.clone()
}

/// Ollama chat client.
pub struct OllamaClient {
    client: Client,
    base_url: String,
}

impl OllamaClient {
    #[must_use]
    pub fn new(base_url: &str) -> Self {
        Self {
            client: build_ollama_http_client(),
            base_url: base_url.trim_end_matches('/').to_string(),
        }
    }

    /// Base URL used for API calls.
    #[must_use]
    pub fn base_url(&self) -> &str {
        &self.base_url
    }

    fn url(&self) -> String {
        format!("{}{PATH_CHAT}", self.base_url)
    }
}

const fn ollama_role(role: LlmRole) -> &'static str {
    match role {
        LlmRole::System => "system",
        LlmRole::User => "user",
        LlmRole::Assistant => "assistant",
        LlmRole::Tool => "tool",
    }
}

#[derive(Deserialize)]
struct OllamaResponse {
    message: OllamaMessage,
    #[serde(default)]
    done_reason: Option<String>,
}
#[derive(Deserialize)]
struct OllamaMessage {
    role: String,
    content: Option<String>,
    #[serde(default)]
    tool_calls: Option<Vec<OllamaToolCall>>,
}
#[derive(Deserialize)]
struct OllamaToolCall {
    #[serde(default)]
    id: Option<String>,
    function: OllamaToolCallFunction,
}
#[derive(Deserialize)]
struct OllamaToolCallFunction {
    name: String,
    arguments: Option<serde_json::Value>,
}

#[derive(Deserialize)]
struct OllamaStreamChunk {
    message: Option<OllamaStreamMessage>,
    response: Option<String>,
}

#[derive(Deserialize)]
struct OllamaStreamMessage {
    content: Option<String>,
}

#[derive(Deserialize)]
struct OllamaTagsResponse {
    models: Vec<OllamaTagModel>,
}

#[derive(Deserialize)]
struct OllamaTagModel {
    name: String,
}

#[derive(Deserialize)]
struct OllamaShowResponse {
    #[serde(default)]
    capabilities: Vec<String>,
}

fn ollama_entry_from_name_and_caps(name: String, caps: &[String]) -> crate::LlmModelEntry {
    let has = |needle: &str| caps.iter().any(|c| c.eq_ignore_ascii_case(needle));
    let vision_from_name = name.contains("llava") || name.contains("vision") || name.contains("vl");
    let vision = has("vision") || vision_from_name;
    let tools = has("tools");
    let chat = has("completion") || caps.is_empty();
    crate::LlmModelEntry {
        id: name.clone(),
        label: name,
        capabilities: Some(crate::ModelCapabilities {
            chat,
            vision,
            tools,
        }),
        max_input_tokens: None,
        max_output_tokens: None,
        billing: None,
        rate_limit_tier: None,
    }
}

fn parse_ollama_response(text: &str) -> Result<LlmResponse, LlmError> {
    let parsed: OllamaResponse = serde_json::from_str(text)?;
    map_ollama_response(parsed)
}

fn map_ollama_response(parsed: OllamaResponse) -> Result<LlmResponse, LlmError> {
    let response = parse_ollama_message(parsed.message);
    let has_tool_calls = response
        .message
        .tool_calls
        .as_ref()
        .is_some_and(|c| !c.is_empty());
    if response.message.content.trim().is_empty() && !has_tool_calls {
        let done_reason = parsed
            .done_reason
            .filter(|r| !r.trim().is_empty())
            .unwrap_or_else(|| "unknown".to_string());
        return Err(LlmError::Provider(format!(
            "Ollama model returned empty content (done_reason={done_reason})"
        )));
    }
    Ok(response)
}

fn parse_ollama_message(message: OllamaMessage) -> LlmResponse {
    let role = match message.role.as_str() {
        "system" => LlmRole::System,
        "user" => LlmRole::User,
        "tool" => LlmRole::Tool,
        _ => LlmRole::Assistant,
    };
    let content = message.content.unwrap_or_default();
    let tool_calls = message.tool_calls.map(|arr| {
        arr.into_iter()
            .map(|t| {
                let id = t.id.unwrap_or_else(|| format!("call_{}", t.function.name));
                let arguments = t
                    .function
                    .arguments
                    .map_or_else(|| "{}".to_string(), |v| v.to_string());
                LlmToolCall {
                    id,
                    name: t.function.name,
                    arguments,
                }
            })
            .collect::<Vec<_>>()
    });
    let tool_calls = if tool_calls.as_ref().is_some_and(Vec::is_empty) {
        None
    } else {
        tool_calls
    };
    LlmResponse {
        message: LlmMessage {
            role,
            content,
            images: None,
            tool_calls,
            tool_call_id: None,
        },
        finish_reason: "stop".to_string(),
        usage: None,
    }
}

fn build_ollama_chat_messages(messages: &[LlmMessage]) -> Vec<serde_json::Value> {
    messages
        .iter()
        .map(|m| {
            let mut obj = serde_json::json!({
                "role": ollama_role(m.role),
                "content": build_ollama_content(m),
            });
            if let Some(ref imgs) = m.images
                && !imgs.base64.is_empty()
            {
                obj["images"] = serde_json::Value::Array(
                    imgs.base64
                        .iter()
                        .cloned()
                        .map(serde_json::Value::String)
                        .collect(),
                );
            }
            if m.role == LlmRole::Tool
                && let Some(ref id) = m.tool_call_id
            {
                obj["tool_call_id"] = serde_json::json!(id);
            }
            if let Some(ref tc) = m.tool_calls {
                let arr: Vec<serde_json::Value> = tc
                    .iter()
                    .map(|t| {
                        let args_str = crate::sanitize_tool_arguments(&t.arguments);
                        let args_value: serde_json::Value = serde_json::from_str(&args_str)
                            .unwrap_or_else(|_| serde_json::json!({}));
                        serde_json::json!({
                            "id": t.id,
                            "type": "function",
                            "function": {
                                "name": t.name,
                                "arguments": args_value,
                            },
                        })
                    })
                    .collect();
                obj["tool_calls"] = serde_json::Value::Array(arr);
            }
            obj
        })
        .collect()
}

fn build_ollama_chat_body(
    ms: &[serde_json::Value],
    model: &str,
    tools: Option<&[LlmToolDef]>,
) -> serde_json::Value {
    let mut body = serde_json::json!({
        "model": model,
        "messages": ms,
        "stream": false,
        "think": false,
        "options": ollama_options_json(),
    });
    if let Some(tools_ref) = tools {
        let tool_defs: Vec<serde_json::Value> = tools_ref
            .iter()
            .map(|t| {
                serde_json::json!({
                    "type": "function",
                    "function": {
                        "name": t.name,
                        "description": t.description,
                        "parameters": t.parameters,
                    },
                })
            })
            .collect();
        body["tools"] = serde_json::Value::Array(tool_defs);
    }
    body
}

async fn ollama_post_and_parse(
    client: &Client,
    url: &str,
    body: &serde_json::Value,
) -> Result<LlmResponse, LlmError> {
    let res = client.post(url).json(body).send().await?;
    let status = res.status();
    let text = res.text().await?;
    if !status.is_success() {
        let response_preview = if text.len() > 500 {
            format!("{}...", &text[..500])
        } else {
            text.clone()
        };
        tracing::warn!(
            status = %status,
            response_preview = %response_preview,
            "Ollama chat request failed"
        );
        return Err(LlmError::Provider(format!("Ollama {status}: {text}")));
    }
    parse_ollama_response(&text)
}

#[async_trait::async_trait]
impl LlmClient for OllamaClient {
    fn provider_id(&self) -> &'static str {
        "ollama"
    }

    async fn chat(
        &self,
        messages: &[LlmMessage],
        tools: Option<&[LlmToolDef]>,
        model: &str,
    ) -> Result<LlmResponse, LlmError> {
        let ms = build_ollama_chat_messages(messages);
        let body = build_ollama_chat_body(&ms, model, tools);
        ollama_post_and_parse(&self.client, &self.url(), &body).await
    }

    fn chat_stream(&self, messages: &[LlmMessage], model: &str) -> Option<ChatStream> {
        let client = self.client.clone();
        let url = self.url();
        let model = model.to_string();
        let messages: Vec<LlmMessage> = messages.to_vec();
        let (tx, rx) =
            tokio::sync::mpsc::channel::<Result<ChatStreamItem, LlmError>>(STREAM_BUFFER);

        tokio::spawn(async move {
            let ms: Vec<serde_json::Value> = messages
                .iter()
                .map(|m| {
                    let mut obj = serde_json::json!({
                        "role": ollama_role(m.role),
                        "content": build_ollama_content(m),
                    });
                    if let Some(ref imgs) = m.images
                        && !imgs.base64.is_empty()
                    {
                        obj["images"] = serde_json::Value::Array(
                            imgs.base64
                                .iter()
                                .cloned()
                                .map(serde_json::Value::String)
                                .collect(),
                        );
                    }
                    obj
                })
                .collect();
            let body = serde_json::json!({
                "model": model,
                "messages": ms,
                "stream": true,
                "think": false,
                "options": ollama_options_json(),
            });
            let res = match client.post(&url).json(&body).send().await {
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
                    .send(Err(LlmError::Provider(format!("Ollama {status}: {text}"))))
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
                            if line.is_empty() {
                                continue;
                            }
                            if let Ok(parsed) = serde_json::from_str::<OllamaStreamChunk>(line) {
                                if let Some(msg) = parsed.message.and_then(|m| m.content)
                                    && !msg.is_empty()
                                    && tx.send(Ok(ChatStreamItem::Content(msg))).await.is_err()
                                {
                                    return;
                                }
                                if let Some(delta) = parsed.response
                                    && !delta.is_empty()
                                    && tx.send(Ok(ChatStreamItem::Content(delta))).await.is_err()
                                {
                                    return;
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

    async fn list_models(&self) -> Result<Vec<crate::LlmModelEntry>, LlmError> {
        let url = format!("{}/api/tags", self.base_url);
        let res = self.client.get(&url).send().await?;
        let status = res.status();
        let text = res.text().await?;
        if !status.is_success() {
            return Err(LlmError::Provider(format!("ollama {status}: {text}")));
        }
        let parsed: OllamaTagsResponse = serde_json::from_str(&text)?;
        let show_url = format!("{}/api/show", self.base_url);
        let futs = parsed.models.into_iter().map(|m| {
            let client = self.client.clone();
            let show_url = show_url.clone();
            async move {
                let caps = match client
                    .post(&show_url)
                    .json(&serde_json::json!({ "name": m.name }))
                    .send()
                    .await
                {
                    Ok(res) if res.status().is_success() => res
                        .json::<OllamaShowResponse>()
                        .await
                        .map_or_default(|s| s.capabilities),
                    _ => Vec::new(),
                };
                ollama_entry_from_name_and_caps(m.name, &caps)
            }
        });
        let mut models = futures_util::future::join_all(futs).await;
        models.sort_by(|a, b| a.id.cmp(&b.id));
        Ok(models)
    }
}

#[cfg(test)]
mod tests {
    use super::ollama_entry_from_name_and_caps;

    #[test]
    fn ollama_caps_tools_only_when_show_lists_tools() {
        let gemma = ollama_entry_from_name_and_caps(
            "gemma3:4b".into(),
            &["completion".into(), "vision".into()],
        );
        let caps = gemma.capabilities.expect("caps");
        assert!(caps.chat);
        assert!(caps.vision);
        assert!(!caps.tools);

        let qwen = ollama_entry_from_name_and_caps(
            "qwen3:8b".into(),
            &["completion".into(), "tools".into(), "thinking".into()],
        );
        let caps = qwen.capabilities.expect("caps");
        assert!(caps.chat);
        assert!(!caps.vision);
        assert!(caps.tools);

        let vl = ollama_entry_from_name_and_caps(
            "qwen3-vl:8b-instruct".into(),
            &["completion".into(), "vision".into(), "tools".into()],
        );
        let caps = vl.capabilities.expect("caps");
        assert!(caps.vision);
        assert!(caps.tools);
    }

    #[test]
    fn ollama_empty_caps_defaults_chat_without_tools() {
        let entry = ollama_entry_from_name_and_caps("unknown:1b".into(), &[]);
        let caps = entry.capabilities.expect("caps");
        assert!(caps.chat);
        assert!(!caps.tools);
    }
}
