// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! MCP server: markets, plan, pattern, Nest alerts and watchlists. Stdio or HTTP via shared config.
//! Also exports in-process tool execution and tool definitions for the API.

mod clients;
mod error;
mod handler;
mod in_process;
mod server;
mod tool_catalog;
mod tools;

pub use clients::{NestClient, RustApiClient};
pub use in_process::{get_tool_definitions, run_tool};
pub use server::{run, run_http};
pub use tool_catalog::{
    TOOLS, all_tool_names, public_router_names, public_tool_count, server_instructions,
};
