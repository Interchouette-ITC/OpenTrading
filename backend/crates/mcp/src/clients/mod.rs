// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! HTTP clients for Nest and Rust API backends used by product MCP tools.

mod nest;
mod rust_api;

pub use nest::NestClient;
pub use rust_api::RustApiClient;
