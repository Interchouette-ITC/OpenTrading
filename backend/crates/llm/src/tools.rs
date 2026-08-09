// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Tool provider trait and chat-with-tools loop.

use crate::{LlmError, LlmMessage, LlmResponse, LlmRouter, LlmToolDef};
use async_trait::async_trait;
use std::borrow::Cow;
use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};
use tracing::{info, warn};

use crate::router::LlmProvider;

fn hash_tool_arguments(arguments: &str) -> u64 {
    let mut hasher = DefaultHasher::new();
    arguments.trim().hash(&mut hasher);
    hasher.finish()
}

/// Provides tool definitions and execution for the LLM (e.g. MCP client).
#[async_trait]
pub trait ToolProvider: Send + Sync {
    /// Returns tool definitions for the model. May be cached.
    async fn list_tools(&self) -> Result<Vec<LlmToolDef>, LlmError>;

    /// Executes a tool by name with JSON arguments; returns result content as string.
    async fn call_tool(&self, name: &str, arguments: &str) -> Result<String, LlmError>;
}

/// Runs chat with optional tool loop: if `tools_provider` is set, gets tools, calls router with tools, and on `tool_calls` executes via provider and repeats until no `tool_calls` or `max_rounds`.
///
/// Returns the final response and the full message list (including tool calls and tool results) so callers can reuse tool data (e.g. for a finance model).
///
/// # Errors
/// Propagates `LlmError` from the router or tool provider.
pub async fn chat_with_tools(
    router: &LlmRouter,
    provider: LlmProvider,
    messages: &[LlmMessage],
    model: &str,
    tools_provider: Option<&dyn ToolProvider>,
    max_rounds: u32,
) -> Result<(LlmResponse, Vec<LlmMessage>), LlmError> {
    let Some(provider_ref) = tools_provider else {
        let response = router.chat(&provider, messages, None, model).await?;
        let mut final_messages = messages.to_vec();
        final_messages.push(response.message.clone());
        return Ok((response, final_messages));
    };

    let tools = provider_ref.list_tools().await?;
    if tools.is_empty() {
        let response = router.chat(&provider, messages, None, model).await?;
        let mut final_messages = messages.to_vec();
        final_messages.push(response.message.clone());
        return Ok((response, final_messages));
    }

    let tools_ref: Cow<'_, [LlmToolDef]> = Cow::Borrowed(&tools);
    let mut current: Vec<LlmMessage> = messages.to_vec();
    let mut rounds: u32 = 0;

    loop {
        rounds += 1;
        let response = router
            .chat(&provider, &current, Some(tools_ref.as_ref()), model)
            .await?;

        let Some(ref tool_calls) = response.message.tool_calls else {
            let mut final_messages = current;
            final_messages.push(response.message.clone());
            return Ok((response, final_messages));
        };
        if tool_calls.is_empty() {
            let mut final_messages = current;
            final_messages.push(response.message.clone());
            return Ok((response, final_messages));
        }

        current.push(LlmMessage {
            role: response.message.role,
            content: response.message.content,
            images: None,
            tool_calls: response.message.tool_calls.clone(),
            tool_call_id: None,
        });

        for tc in tool_calls {
            let arguments_hash = hash_tool_arguments(&tc.arguments);
            info!(
                step = "llm_tool_call_start",
                tool = %tc.name,
                round = rounds,
                arguments_hash = arguments_hash,
                "llm_tool_call"
            );
            let content = match provider_ref.call_tool(&tc.name, &tc.arguments).await {
                Ok(s) => {
                    info!(
                        step = "llm_tool_call_done",
                        tool = %tc.name,
                        round = rounds,
                        arguments_hash = arguments_hash,
                        result_len = s.len(),
                        "llm_tool_call"
                    );
                    s
                }
                Err(e) => {
                    let msg = e.to_string();
                    let is_param_error = msg.contains("deserialize parameters")
                        || msg.contains("invalid type")
                        || msg.contains("exchange_id is required")
                        || msg.contains("did not match any variant")
                        || msg.contains("NumOrStr");
                    if is_param_error {
                        warn!(
                            tool = %tc.name,
                            arguments = %tc.arguments,
                            "tool param error: exchange_id required and must be a number"
                        );
                        "Invalid parameters: exchange_id is required and must be a number. Call list_exchanges to get valid exchange_id values.".to_string()
                    } else {
                        warn!(
                            step = "llm_tool_call_error",
                            tool = %tc.name,
                            round = rounds,
                            arguments_hash = arguments_hash,
                            error = %msg,
                            "llm_tool_call"
                        );
                        format!("error: {msg}")
                    }
                }
            };
            current.push(LlmMessage::tool_result(content, &tc.id));
        }

        if rounds >= max_rounds {
            break;
        }
    }

    let response = router
        .chat(&provider, &current, Some(tools_ref.as_ref()), model)
        .await?;
    let mut final_messages = current;
    final_messages.push(response.message.clone());
    Ok((response, final_messages))
}
