// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Binance WebSocket 24hr ticker feed. Subscribes to symbols from the registry for this exchange;
//! resubscribes when the set changes. Same pattern intended for `KuCoin` and Coinbase.

use super::state::TickerState;
use super::subscription::SubscriptionRegistry;
use super::utc_midnight::spawn_spot_midnight_fetches;
use super::ws_keepalive::{empty_ping, new_client_ping_ticker, reply_protocol_ping, text_message};
use crate::{BinanceClient, Ticker24h};
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use std::collections::HashSet;
use std::sync::Arc;
use tokio_tungstenite::{connect_async, tungstenite::Message};

const BINANCE_WS_URL: &str = "wss://stream.binance.com:9443/ws";

#[derive(Debug, Deserialize)]
struct BinanceTickerEvent {
    #[serde(rename = "e")]
    event_type: String,
    #[serde(rename = "s")]
    symbol: String,
    #[serde(rename = "o")]
    open_price_24h: String,
    #[serde(rename = "c")]
    last_price: String,
    #[serde(rename = "v")]
    volume: String,
    // Extended fields - all optional since we parse what's available.
    #[serde(rename = "h", default)]
    high_24h: Option<String>,
    #[serde(rename = "l", default)]
    low_24h: Option<String>,
    #[serde(rename = "w", default)]
    weighted_avg_price: Option<String>,
    #[serde(rename = "x", default)]
    prev_day_close: Option<String>,
    #[serde(rename = "q", default)]
    quote_volume: Option<String>,
    #[serde(rename = "n", default)]
    num_trades: Option<u64>,
    #[serde(rename = "b", default)]
    bid_price: Option<String>,
    #[serde(rename = "a", default)]
    ask_price: Option<String>,
    #[serde(rename = "O", default)]
    stats_open_time: Option<i64>,
    #[serde(rename = "C", default)]
    stats_close_time: Option<i64>,
    #[serde(rename = "F", default)]
    first_trade_id: Option<u64>,
    #[serde(rename = "L", default)]
    last_trade_id: Option<u64>,
    #[serde(rename = "Q", default)]
    last_trade_qty: Option<String>,
}

#[derive(Debug, Deserialize)]
struct BinanceKlineWrapper {
    #[serde(rename = "e")]
    event_type: String,
    #[serde(rename = "s")]
    symbol: String,
    #[serde(rename = "k")]
    kline: BinanceKline,
}

#[derive(Debug, Deserialize)]
struct BinanceKline {
    #[serde(rename = "i")]
    interval: String,
    #[serde(rename = "o")]
    open: String,
}

/// Run the Binance ticker feed: connect, subscribe to registry symbols for `exchange_id`,
/// process messages, resubscribe when registry changes, reconnect on disconnect.
/// After each state update, sends (symbol, `exchange_id`) on `tick_tx` so watchlist handler can push.
pub async fn run_binance_feed(
    state: TickerState,
    registry: Arc<SubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: tokio::sync::broadcast::Sender<(String, u64)>,
) {
    super::run_with_backoff::run_with_reconnect("Binance", true, || {
        connect_and_run(&state, &registry, exchange_id, &tick_tx)
    })
    .await;
}

fn do_binance_subscribe(list: &[String], exchange_id: u64) -> String {
    let params: Vec<String> = list
        .iter()
        .flat_map(|s| vec![format!("{}@ticker", s), format!("{}@kline_1d", s)])
        .collect();
    let msg = serde_json::json!({
        "method": "SUBSCRIBE",
        "params": params,
        "id": 1
    });
    super::logging::websocket_ready("Binance", exchange_id, list.len(), "ticker + kline_1d");
    msg.to_string()
}

/// Handles one text frame: kline (UTC midnight) or 24hr ticker. Returns false to break the loop.
async fn handle_binance_text(
    text: &str,
    state: &TickerState,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
) -> bool {
    if let Ok(k_wrapped) = serde_json::from_str::<BinanceKlineWrapper>(text)
        && k_wrapped.event_type == "kline"
        && k_wrapped.kline.interval == "1d"
    {
        let symbol = k_wrapped.symbol.to_lowercase();
        let open_price_midnight = super::utc_midnight::parse_f64(&k_wrapped.kline.open);
        state
            .set_utc_midnight_price(symbol.clone(), exchange_id, open_price_midnight)
            .await;
        return true;
    }

    let Ok(ev) = serde_json::from_str::<BinanceTickerEvent>(text) else {
        return true;
    };
    if ev.event_type != "24hrTicker" {
        return true;
    }
    let last_price = super::utc_midnight::parse_f64(&ev.last_price);
    let volume = super::utc_midnight::parse_f64(&ev.volume);
    let symbol = ev.symbol.to_lowercase();
    let ws_rolling_24h = super::utc_midnight::parse_f64(&ev.open_price_24h);
    let price_24h_at_midnight = state
        .get_utc_midnight_price(&symbol, exchange_id)
        .await
        .unwrap_or(ws_rolling_24h);
    let bid_price = ev
        .bid_price
        .as_ref()
        .map(|s| super::utc_midnight::parse_f64(s));
    let ask_price = ev
        .ask_price
        .as_ref()
        .map(|s| super::utc_midnight::parse_f64(s));
    let extended = crate::TickerExtended {
        high_24h: ev
            .high_24h
            .as_ref()
            .map(|s| super::utc_midnight::parse_f64(s)),
        low_24h: ev
            .low_24h
            .as_ref()
            .map(|s| super::utc_midnight::parse_f64(s)),
        weighted_avg_price: ev
            .weighted_avg_price
            .as_ref()
            .map(|s| super::utc_midnight::parse_f64(s)),
        prev_day_close: ev
            .prev_day_close
            .as_ref()
            .map(|s| super::utc_midnight::parse_f64(s)),
        quote_volume: ev
            .quote_volume
            .as_ref()
            .map(|s| super::utc_midnight::parse_f64(s)),
        num_trades: ev.num_trades,
        stats_open_time: ev.stats_open_time,
        stats_close_time: ev.stats_close_time,
        first_trade_id: ev.first_trade_id,
        last_trade_id: ev.last_trade_id,
        last_trade_qty: ev
            .last_trade_qty
            .as_ref()
            .map(|s| super::utc_midnight::parse_f64(s)),
        rolling_24h_open: Some(ws_rolling_24h),
    };
    let ticker = Ticker24h {
        symbol: symbol.clone(),
        last_price,
        last_price_display: Some(ev.last_price.clone()),
        volume,
        price_at_utc_midnight: Some(price_24h_at_midnight),
        bid_price,
        ask_price,
        extended: Some(extended),
    };
    state.set(symbol.clone(), exchange_id, ticker).await;
    let _ = tick_tx.send((symbol, exchange_id));
    true
}

async fn connect_and_run(
    state: &TickerState,
    registry: &SubscriptionRegistry,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    registry.wait_until_symbols(exchange_id).await;
    let (ws_stream, _response) = connect_async(BINANCE_WS_URL).await?;
    let (mut write, mut read) = ws_stream.split();
    let mut subscribed: HashSet<String> = HashSet::new();
    let mut ping_tick = new_client_ping_ticker();
    ping_tick.tick().await;

    loop {
        let wanted = registry.symbols_for_exchange(exchange_id).await;
        if wanted != subscribed {
            let symbols: Vec<String> = wanted.iter().cloned().collect();
            super::logging::watchlist_updated("Binance", exchange_id, &symbols);
            if !symbols.is_empty() {
                spawn_spot_midnight_fetches(
                    state.clone(),
                    exchange_id,
                    "Binance",
                    symbols.clone(),
                    |symbol| {
                        let client = BinanceClient::new();
                        async move { client.get_price_at_utc_midnight(&symbol).await }
                    },
                );
                let body = do_binance_subscribe(&symbols, exchange_id);
                if write.send(text_message(body)).await.is_err() {
                    break;
                }
            }
            subscribed = wanted;
        }

        tokio::select! {
            () = registry.wait_for_change() => {}
            _ = ping_tick.tick() => {
                if write.send(empty_ping()).await.is_err() {
                    break;
                }
            }
            Some(msg) = read.next() => {
                let msg = msg?;
                let text = match msg {
                    Message::Text(t) => t.to_string(),
                    Message::Ping(data) => {
                        let _ = reply_protocol_ping(&mut write, data).await;
                        continue;
                    }
                    Message::Close(_) => break,
                    _ => continue,
                };
                if !handle_binance_text(&text, state, exchange_id, tick_tx).await {
                    break;
                }
            }
        }
    }

    Ok(())
}
