// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Provider catalog and registry helpers.

pub mod catalog;

pub use catalog::{
    DEFAULT_OLLAMA_BASE_URL, PROVIDER_CATALOG, ProviderKind, ProviderSpec, get_provider_spec,
    is_known_provider_id, normalize_provider_id,
};
