// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! MCP client over stdio (spawns the MCP binary as child process). Implements `ToolProvider`.

use crate::{LlmError, LlmToolDef, ToolProvider};
use async_trait::async_trait;
use rmcp::model::{CallToolRequestParams, CallToolResult};
use rmcp::service::RunningService;
use rmcp::transport::TokioChildProcess;
use rmcp::{RoleClient, serve_client};
use serde_json::Value as JsonValue;
use tokio::process::Command;
use tokio::sync::Mutex;

/// MCP client that connects to an MCP server via stdio (spawned child process). Caches tools/list.
pub struct McpClient {
    service: Mutex<RunningService<RoleClient, ()>>,
    tools_cache: Mutex<Option<Vec<LlmToolDef>>>,
}

impl McpClient {
    /// Spawns the MCP binary at `bin_path` and connects over stdio. Returns an error if spawn or MCP initialize fails.
    ///
    /// # Errors
    /// Returns `LlmError::ToolProvider` if the process fails to spawn or MCP handshake fails.
    pub async fn spawn(bin_path: &str) -> Result<Self, LlmError> {
        let transport = TokioChildProcess::new(Command::new(bin_path))
            .map_err(|e| LlmError::ToolProvider(format!("spawn MCP process: {e}")))?;
        let service = serve_client((), transport)
            .await
            .map_err(|e| LlmError::ToolProvider(format!("MCP initialize: {e}")))?;
        Ok(Self {
            service: Mutex::new(service),
            tools_cache: Mutex::new(None),
        })
    }
}

fn mcp_tool_to_llm(tool: &rmcp::model::Tool) -> LlmToolDef {
    let description = tool.description.as_deref().unwrap_or("").to_string();
    let parameters = serde_json::to_value(tool.input_schema.as_ref())
        .unwrap_or_else(|_| JsonValue::Object(serde_json::Map::new()));
    LlmToolDef {
        name: tool.name.to_string(),
        description,
        parameters,
    }
}

fn call_tool_result_to_string(result: &CallToolResult) -> String {
    let mut out = String::new();
    for content in &result.content {
        if let Some(text) = content.as_text() {
            if !out.is_empty() {
                out.push('\n');
            }
            out.push_str(&text.text);
        }
    }
    if out.is_empty()
        && result.structured_content.is_some()
        && let Some(ref v) = result.structured_content
    {
        out = serde_json::to_string(v).unwrap_or_default();
    }
    out
}

#[async_trait]
impl ToolProvider for McpClient {
    async fn list_tools(&self) -> Result<Vec<LlmToolDef>, LlmError> {
        let cache = self.tools_cache.lock().await;
        if let Some(ref tools) = *cache {
            return Ok(tools.clone());
        }
        drop(cache);
        let guard = self.service.lock().await;
        let result = guard
            .peer()
            .list_all_tools()
            .await
            .map_err(|e| LlmError::ToolProvider(format!("tools/list: {e}")))?;
        drop(guard);
        let tools: Vec<LlmToolDef> = result.into_iter().map(|t| mcp_tool_to_llm(&t)).collect();
        *self.tools_cache.lock().await = Some(tools.clone());
        Ok(tools)
    }

    async fn call_tool(&self, name: &str, arguments: &str) -> Result<String, LlmError> {
        let args = if arguments.trim().is_empty() {
            None
        } else {
            serde_json::from_str(arguments)
                .ok()
                .and_then(|v: JsonValue| v.as_object().cloned())
        };
        let guard = self.service.lock().await;
        let mut params = CallToolRequestParams::new(name.to_string());
        if let Some(args) = args {
            params = params.with_arguments(args);
        }
        let result = guard
            .peer()
            .call_tool(params)
            .await
            .map_err(|e| LlmError::ToolProvider(format!("tools/call: {e}")))?;
        drop(guard);
        Ok(call_tool_result_to_string(&result))
    }
}
