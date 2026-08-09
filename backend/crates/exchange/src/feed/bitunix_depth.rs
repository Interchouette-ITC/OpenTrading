// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Shared Bitunix depth WebSocket parsing (`depth_book15` push format).

use super::order_book_persist::{parse_string_pair_levels, sort_book_side};
use super::state::OrderBookState;
use super::utc_midnight;
use crate::common::order_book::{FEED_ORDERBOOK_MAX_DEPTH, from_sorted_sides};
use crate::instrument::InstrumentKey;
use serde::Deserialize;

pub const BITUNIX_DEPTH_CHANNEL: &str = "depth_book15";

#[derive(Debug, Deserialize)]
pub struct BitunixWsDepthEnvelope {
    pub ch: Option<String>,
    pub symbol: Option<String>,
    pub ts: Option<i64>,
    pub data: Option<BitunixWsDepthData>,
}

#[derive(Debug, Deserialize)]
pub struct BitunixWsDepthData {
    #[serde(default)]
    pub b: Vec<[String; 2]>,
    #[serde(default)]
    pub a: Vec<[String; 2]>,
}

pub fn depth_subscribe_message(symbols: &[String]) -> String {
    let args: Vec<serde_json::Value> = symbols
        .iter()
        .map(|symbol| {
            serde_json::json!({
                "symbol": symbol.to_uppercase(),
                "ch": BITUNIX_DEPTH_CHANNEL,
            })
        })
        .collect();
    serde_json::json!({
        "op": "subscribe",
        "args": args,
    })
    .to_string()
}

/// Returns `true` when the frame was a depth push and was handled.
pub async fn handle_bitunix_depth_text(
    text: &str,
    order_book_state: &OrderBookState,
    exchange_id: u64,
    market_type: crate::MarketType,
) -> bool {
    let Ok(msg) = serde_json::from_str::<BitunixWsDepthEnvelope>(text) else {
        return false;
    };
    let Some(channel) = msg.ch else {
        return false;
    };
    if !channel.starts_with("depth_book") {
        return false;
    }
    let Some(data) = msg.data else {
        return false;
    };
    let symbol = msg.symbol.unwrap_or_default().trim().to_lowercase();
    if symbol.is_empty() {
        return false;
    }
    let mut bids = parse_string_pair_levels(&data.b);
    let mut asks = parse_string_pair_levels(&data.a);
    sort_book_side(&mut bids, true);
    sort_book_side(&mut asks, false);
    let updated_at_ms = msg.ts.or_else(|| Some(utc_midnight::now_epoch_ms()));
    let book = from_sorted_sides(&bids, &asks, FEED_ORDERBOOK_MAX_DEPTH, updated_at_ms);
    let key = InstrumentKey {
        symbol,
        exchange_id,
        market_type,
    };
    order_book_state.set_for(key, book).await;
    true
}

#[cfg(test)]
mod tests {
    use super::{depth_subscribe_message, handle_bitunix_depth_text};
    use crate::MarketType;
    use crate::feed::OrderBookState;

    #[test]
    fn depth_subscribe_message_uses_book15_channel() {
        let body = depth_subscribe_message(&["btcusdt".to_string()]);
        assert!(body.contains("depth_book15"));
        assert!(body.contains("BTCUSDT"));
    }

    #[tokio::test]
    async fn handle_depth_push_updates_order_book_state() {
        let state = OrderBookState::new();
        let payload = r#"{
            "ch": "depth_book15",
            "symbol": "BTCUSDT",
            "ts": 1000,
            "data": {
                "b": [["100.0", "1.5"]],
                "a": [["101.0", "2.0"]]
            }
        }"#;
        assert!(handle_bitunix_depth_text(payload, &state, 12, MarketType::Perpetual).await);
        let book = state
            .get("btcusdt", 12, MarketType::Perpetual)
            .await
            .expect("book stored");
        assert_eq!(book.bids.len(), 1);
        assert_eq!(book.asks.len(), 1);
    }
}
