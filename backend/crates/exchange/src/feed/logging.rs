// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Shared tracing helpers for feed watchlist updates and REST/WebSocket lifecycle.

fn sorted_symbols(symbols: &[String]) -> Vec<String> {
    let mut out: Vec<String> = symbols.to_vec();
    out.sort();
    out
}

/// Current watchlist symbol set for this exchange changed (always the full set now).
pub fn watchlist_updated(exchange: &'static str, exchange_id: u64, symbols: &[String]) {
    let symbols = sorted_symbols(symbols);
    tracing::info!(
        exchange_id,
        symbols_count = symbols.len(),
        symbols = ?symbols,
        exchange = exchange,
        "{exchange} feed: watchlist symbols updated"
    );
}

/// UTC midnight reference price stored from REST for one symbol.
pub fn utc_midnight_price_stored(exchange: &'static str, symbol: &str, price: f64) {
    tracing::info!(
        symbol = %symbol,
        price = price,
        exchange = exchange,
        "{exchange}: UTC midnight price stored"
    );
}

/// UTC midnight REST fetch failed for one symbol.
pub fn utc_midnight_price_failed(
    exchange: &'static str,
    symbol: &str,
    error: &impl std::fmt::Display,
) {
    tracing::warn!(
        symbol = %symbol,
        error = %error,
        exchange = exchange,
        "{exchange}: UTC midnight price not stored"
    );
}

/// WebSocket channels are active for the current watchlist size.
pub fn websocket_ready(
    exchange: &'static str,
    exchange_id: u64,
    symbols_count: usize,
    channels: &'static str,
) {
    tracing::info!(
        exchange_id,
        symbols_count = symbols_count,
        channels = channels,
        exchange = exchange,
        "{exchange} feed: WebSocket streaming"
    );
}

#[cfg(test)]
mod tests {
    use super::sorted_symbols;

    #[test]
    fn sorted_symbols_are_lexicographic() {
        let input = vec![
            "btcusdt".to_string(),
            "ethusdt".to_string(),
            "adausdt".to_string(),
        ];
        assert_eq!(
            sorted_symbols(&input),
            vec![
                "adausdt".to_string(),
                "btcusdt".to_string(),
                "ethusdt".to_string()
            ]
        );
    }
}
