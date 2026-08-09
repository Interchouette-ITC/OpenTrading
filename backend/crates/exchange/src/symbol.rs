// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Parse BASE+QUOTE from normalized symbols (e.g. ETHUSDT, ETHUSDC, ETHBTC). Quote is derived from the symbol, not a global constant.

/// Splits a normalized symbol (e.g. ETHUSDT, ETHUSDC) into (base, quote). Returns None if no known quote suffix matches.
#[must_use]
pub fn symbol_base_quote(symbol: &str) -> Option<(String, String)> {
    let s = symbol.trim().to_uppercase();
    for &suffix in crate::quote::QUOTE_SUFFIXES {
        if s.ends_with(suffix) {
            let base = s.trim_end_matches(suffix).to_string();
            if !base.is_empty() {
                return Some((base, suffix.to_string()));
            }
        }
    }
    None
}

/// Converts normalized symbol to exchange `product_id` format "BASE-QUOTE" (Coinbase/`KuCoin`). Returns None if symbol cannot be parsed.
#[must_use]
pub fn symbol_to_product_id(symbol: &str) -> Option<String> {
    symbol_base_quote(symbol).map(|(base, quote)| format!("{base}-{quote}"))
}

/// Converts exchange `product_id` "BASE-QUOTE" to normalized symbol "BASEQUOTE".
#[must_use]
pub fn symbol_from_product_id(product_id: &str) -> String {
    product_id.replace('-', "")
}
