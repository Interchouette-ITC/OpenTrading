// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Composable traits for exchange adapters.

mod ohlc_policy;
mod symbol_format;

pub use ohlc_policy::{ALL_CANONICAL_OHLC_INTERVALS, OhlcFetchStrategy, OhlcPolicy};
pub use symbol_format::SymbolFormat;
