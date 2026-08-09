// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Kraken asset alias and symbol mapping between canonical BASEQUOTE and Kraken wire formats.

use crate::symbol::symbol_base_quote;

/// Maps canonical asset code to Kraken REST asset code.
fn canonical_asset_to_kraken(asset: &str) -> String {
    match asset.to_uppercase().as_str() {
        "BTC" => "XBT".to_string(),
        "DOGE" => "XDG".to_string(),
        other => other.to_string(),
    }
}

/// Maps Kraken asset code to canonical asset code.
fn kraken_asset_to_canonical(asset: &str) -> String {
    let upper = asset.to_uppercase();
    match upper.as_str() {
        "XBT" | "XXBT" => "BTC".to_string(),
        "XDG" | "XXDG" => "DOGE".to_string(),
        "ZUSD" | "USD" => "USD".to_string(),
        "USDT" => "USDT".to_string(),
        "USDC" => "USDC".to_string(),
        other if other.starts_with('X') && other.len() > 1 => other[1..].to_string(),
        other if other.starts_with('Z') && other.len() > 1 => other[1..].to_string(),
        other => other.to_string(),
    }
}

/// Canonical symbol (e.g. BTCUSDT) to Kraken REST pair (e.g. XBTUSDT).
#[must_use]
pub fn canonical_to_rest_pair(symbol: &str) -> Option<String> {
    let (base, quote) = symbol_base_quote(symbol)?;
    Some(format!(
        "{}{}",
        canonical_asset_to_kraken(&base),
        canonical_asset_to_kraken(&quote)
    ))
}

/// Kraken REST pair to canonical symbol.
#[must_use]
pub fn rest_pair_to_canonical(pair: &str) -> String {
    let pair = pair.trim().to_uppercase();
    for quote in ["USDT", "USDC", "USD", "EUR", "GBP", "BTC", "ETH"] {
        if let Some(base_part) = pair.strip_suffix(quote)
            && !base_part.is_empty()
        {
            let base = kraken_asset_to_canonical(base_part);
            return format!("{base}{quote}");
        }
    }
    pair
}

/// Canonical symbol to Kraken WebSocket v2 slash symbol (e.g. BTC/USDT).
#[must_use]
pub fn canonical_to_ws_symbol(symbol: &str) -> Option<String> {
    let (base, quote) = symbol_base_quote(symbol)?;
    Some(format!("{base}/{quote}"))
}

/// Kraken WebSocket v2 slash symbol to canonical symbol.
#[must_use]
pub fn ws_symbol_to_canonical(ws_symbol: &str) -> String {
    let parts: Vec<&str> = ws_symbol.split('/').collect();
    if parts.len() == 2 {
        format!("{}{}", parts[0].to_uppercase(), parts[1].to_uppercase())
    } else {
        rest_pair_to_canonical(ws_symbol)
    }
}

#[cfg(test)]
mod tests {
    use super::{canonical_to_rest_pair, canonical_to_ws_symbol, rest_pair_to_canonical};

    #[test]
    fn btcusdt_round_trip_rest() {
        let wire = canonical_to_rest_pair("BTCUSDT").expect("wire");
        assert_eq!(wire, "XBTUSDT");
        assert_eq!(rest_pair_to_canonical(&wire), "BTCUSDT");
    }

    #[test]
    fn btcusdt_round_trip_ws() {
        let ws = canonical_to_ws_symbol("BTCUSDT").expect("ws");
        assert_eq!(ws, "BTC/USDT");
    }
}
