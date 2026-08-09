// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Bitunix perpetual public WebSocket feed (`ticker` + `depth_book15` channels).

use super::bitunix_depth::{depth_subscribe_message, handle_bitunix_depth_text};
use super::orderbook_subscription::OrderBookSubscriptionRegistry;
use super::state::{OrderBookState, TickerState};
use super::subscription::SubscriptionRegistry;
use super::subscription_union::{merged_symbols_for_market, wait_until_merged_symbols_for_market};
use super::ws_keepalive::text_message;
use crate::instrument::InstrumentKey;
use crate::{BitunixPerpetualClient, MarketType, Ticker24h, TickerExtended};
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use std::collections::HashSet;
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tokio_tungstenite::{connect_async, tungstenite::Message};

const BITUNIX_PERP_WS_URL: &str = "wss://fapi.bitunix.com/public/";
/// Bitunix closes idle public sockets without periodic `{"op":"ping",...}` (see their WS docs).
const BITUNIX_PING_INTERVAL_SECS: u64 = 20;

#[derive(Debug, Deserialize)]
struct BitunixWsMessage {
    ch: Option<String>,
    symbol: Option<String>,
    data: Option<BitunixWsTickerData>,
}

#[derive(Debug, Deserialize)]
struct BitunixWsTickerData {
    #[serde(rename = "la")]
    last_price: Option<String>,
    o: Option<String>,
    h: Option<String>,
    l: Option<String>,
    b: Option<String>,
    q: Option<String>,
}

pub async fn run_bitunix_perpetual_feed(
    state: TickerState,
    order_book_state: OrderBookState,
    registry: Arc<SubscriptionRegistry>,
    order_book_registry: Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: tokio::sync::broadcast::Sender<(String, u64)>,
) {
    super::run_with_backoff::run_with_reconnect("Bitunix Perpetual", false, || {
        connect_and_run(
            &state,
            &order_book_state,
            &registry,
            &order_book_registry,
            exchange_id,
            &tick_tx,
        )
    })
    .await;
}

fn bitunix_ticker_subscribe_message(symbols: &[String]) -> String {
    let args: Vec<serde_json::Value> = symbols
        .iter()
        .map(|symbol| {
            serde_json::json!({
                "symbol": symbol.to_uppercase(),
                "ch": "ticker",
            })
        })
        .collect();
    serde_json::json!({
        "op": "subscribe",
        "args": args,
    })
    .to_string()
}

fn bitunix_ping_message() -> String {
    let ping = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |duration| duration.as_secs());
    serde_json::json!({
        "op": "ping",
        "ping": ping,
    })
    .to_string()
}

/// Returns true for connect/subscribe acks and ping/pong control frames.
fn bitunix_control_handled(text: &str) -> bool {
    let Ok(value) = serde_json::from_str::<serde_json::Value>(text) else {
        return false;
    };
    matches!(
        value.get("op").and_then(serde_json::Value::as_str),
        Some("connect" | "ping" | "pong" | "subscribe" | "unsubscribe")
    )
}

/// UTC-midnight REST runs for watchlist symbols only; order-book panel uses WS depth only.
fn symbols_for_utc_midnight_rest(
    new_symbols: &[String],
    watchlist_symbols: &HashSet<String>,
) -> Vec<String> {
    new_symbols
        .iter()
        .filter(|symbol| watchlist_symbols.contains(*symbol))
        .cloned()
        .collect()
}

async fn bitunix_rest_snapshot(state: &TickerState, symbols: &[String], exchange_id: u64) {
    let client = BitunixPerpetualClient::for_feed();
    for symbol in symbols {
        match client.get_price_at_utc_midnight(symbol).await {
            Ok(price) => {
                let key = InstrumentKey {
                    symbol: symbol.trim().to_lowercase(),
                    exchange_id,
                    market_type: MarketType::Perpetual,
                };
                state.set_utc_midnight_price_for(key, price).await;
                super::logging::utc_midnight_price_stored("Bitunix Perpetual", symbol, price);
            }
            Err(error) => {
                super::logging::utc_midnight_price_failed("Bitunix Perpetual", symbol, &error);
            }
        }
    }
}

async fn connect_and_run(
    state: &TickerState,
    order_book_state: &OrderBookState,
    registry: &SubscriptionRegistry,
    order_book_registry: &OrderBookSubscriptionRegistry,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    wait_until_merged_symbols_for_market(
        registry,
        order_book_registry,
        exchange_id,
        MarketType::Perpetual,
    )
    .await;
    let (ws, _) = connect_async(BITUNIX_PERP_WS_URL).await?;
    let (mut write, mut read) = ws.split();
    let mut subscribed: HashSet<String> = HashSet::new();
    let mut ping_tick = tokio::time::interval(Duration::from_secs(BITUNIX_PING_INTERVAL_SECS));
    ping_tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
    ping_tick.tick().await;

    loop {
        let wanted = merged_symbols_for_market(
            registry,
            order_book_registry,
            exchange_id,
            MarketType::Perpetual,
        )
        .await;
        if wanted != subscribed {
            let new_symbols: Vec<String> = wanted.difference(&subscribed).cloned().collect();
            if !new_symbols.is_empty() {
                let watchlist_symbols = registry.symbols_for_exchange(exchange_id).await;
                let rest_symbols = symbols_for_utc_midnight_rest(&new_symbols, &watchlist_symbols);
                if !rest_symbols.is_empty() {
                    bitunix_rest_snapshot(state, &rest_symbols, exchange_id).await;
                }
                let ticker_msg = bitunix_ticker_subscribe_message(&new_symbols);
                if write.send(text_message(ticker_msg)).await.is_err() {
                    break;
                }
                let depth_msg = depth_subscribe_message(&new_symbols);
                if write.send(text_message(depth_msg)).await.is_err() {
                    break;
                }
            }
            super::logging::websocket_ready(
                "Bitunix Perpetual",
                exchange_id,
                wanted.len(),
                "ticker + depth_book15",
            );
            subscribed = wanted;
        }

        tokio::select! {
            () = registry.wait_for_change() => {}
            () = order_book_registry.wait_for_change() => {}
            _ = ping_tick.tick() => {
                let body = bitunix_ping_message();
                if write.send(text_message(body)).await.is_err() {
                    break;
                }
            }
            Some(msg) = read.next() => {
                let msg = msg?;
                match msg {
                    Message::Text(text) => {
                        let text = text.as_str();
                        if bitunix_control_handled(text) {
                            continue;
                        }
                        if handle_bitunix_depth_text(
                            text,
                            order_book_state,
                            exchange_id,
                            MarketType::Perpetual,
                        )
                        .await
                        {
                            continue;
                        }
                        handle_bitunix_ticker_text(text, state, exchange_id, tick_tx).await;
                    }
                    Message::Ping(payload) => {
                        let _ = write.send(Message::Pong(payload)).await;
                    }
                    Message::Close(_) => break,
                    _ => {}
                }
            }
        }
    }
    Ok(())
}

async fn handle_bitunix_ticker_text(
    text: &str,
    state: &TickerState,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
) {
    let Ok(msg) = serde_json::from_str::<BitunixWsMessage>(text) else {
        return;
    };
    if msg.ch.as_deref() != Some("ticker") {
        return;
    }
    let Some(data) = msg.data else {
        return;
    };
    let symbol = msg.symbol.unwrap_or_default().trim().to_lowercase();
    if symbol.is_empty() {
        return;
    }
    let last_price = data
        .last_price
        .as_deref()
        .and_then(|v| v.parse::<f64>().ok())
        .filter(|v| v.is_finite())
        .unwrap_or(0.0);
    let volume = data
        .b
        .as_deref()
        .and_then(|v| v.parse::<f64>().ok())
        .filter(|v| v.is_finite())
        .unwrap_or(0.0);
    let rolling_24h_open = data.o.as_deref().and_then(|v| v.parse::<f64>().ok());
    let key = InstrumentKey {
        symbol: symbol.clone(),
        exchange_id,
        market_type: MarketType::Perpetual,
    };
    let price_24h_at_midnight = state
        .get_utc_midnight_price_for(&key)
        .await
        .unwrap_or_else(|| rolling_24h_open.unwrap_or(last_price));
    let ticker = Ticker24h {
        symbol: symbol.clone(),
        last_price,
        last_price_display: data.last_price.clone(),
        volume,
        price_at_utc_midnight: Some(price_24h_at_midnight),
        bid_price: None,
        ask_price: None,
        extended: Some(TickerExtended {
            high_24h: data.h.as_deref().and_then(|v| v.parse().ok()),
            low_24h: data.l.as_deref().and_then(|v| v.parse().ok()),
            weighted_avg_price: None,
            prev_day_close: None,
            quote_volume: data.q.as_deref().and_then(|v| v.parse().ok()),
            num_trades: None,
            stats_open_time: None,
            stats_close_time: None,
            first_trade_id: None,
            last_trade_id: None,
            last_trade_qty: None,
            rolling_24h_open,
        }),
    };
    state.set_for(key, ticker).await;
    let _ = tick_tx.send((symbol, exchange_id));
}

#[cfg(test)]
mod tests {
    use super::{bitunix_control_handled, bitunix_ping_message, symbols_for_utc_midnight_rest};
    use std::collections::HashSet;

    #[test]
    fn utc_midnight_rest_skips_order_book_only_symbols() {
        let watchlist = HashSet::from(["btcusdt".to_string()]);
        let new_symbols = vec!["btcusdt".to_string(), "ethusdt".to_string()];
        let rest = symbols_for_utc_midnight_rest(&new_symbols, &watchlist);
        assert_eq!(rest, vec!["btcusdt".to_string()]);
    }

    #[test]
    fn ping_message_uses_seconds_timestamp() {
        let body = bitunix_ping_message();
        let value: serde_json::Value = serde_json::from_str(&body).expect("json");
        assert_eq!(value["op"], "ping");
        assert!(value["ping"].as_u64().is_some());
    }

    #[test]
    fn control_handler_skips_connect_and_pong() {
        assert!(bitunix_control_handled(
            r#"{"op":"connect","data":{"result":true}}"#
        ));
        assert!(bitunix_control_handled(
            r#"{"op":"ping","pong":1732519687,"ping":1732519690}"#
        ));
        assert!(!bitunix_control_handled(
            r#"{"ch":"ticker","symbol":"BTCUSDT","data":{"la":"1"}}"#
        ));
    }
}
