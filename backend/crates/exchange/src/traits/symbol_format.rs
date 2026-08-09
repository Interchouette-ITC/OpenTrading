// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

/// Wire symbol layout for an exchange adapter.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum SymbolFormat {
    /// Native concatenated pair, e.g. `BTCUSDT`.
    Concat,
    /// Hyphen-separated pair, e.g. `BTC-USDT`.
    Hyphen,
    /// Slash-separated pair, e.g. `BTC/USDT`.
    Slash,
    /// Lowercase slash pair for URL paths, e.g. `btc/usdt`.
    LowercaseSlash,
    /// Lowercase underscore pair, e.g. `btc_usdt`.
    Underscore,
}
