// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! OKX public WebSocket feed (tickers + daily candle for UTC midnight + books5 depth).

use super::order_book_persist::{parse_json_string_pair_levels, persist_spot_order_book};
use super::orderbook_subscription::OrderBookSubscriptionRegistry;
use super::state::{OrderBookState, TickerState};
use super::subscription::SubscriptionRegistry;
use super::subscription_union::{merged_spot_symbols, wait_until_merged_spot_symbols};
use super::utc_midnight::spawn_spot_midnight_fetches;
use super::ws_keepalive::{
    new_client_ping_ticker, okx_ping_reply, reply_protocol_ping, text_message,
};
use crate::{OkxClient, Ticker24h};
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use std::collections::HashSet;
use std::sync::Arc;
use tokio_tungstenite::{connect_async, tungstenite::Message};

const OKX_WS_URL: &str = "wss://ws.okx.com:8443/ws/v5/public";

#[derive(Debug, Deserialize)]
struct OkxWsEnvelope {
    arg: Option<OkxWsArg>,
    data: Option<Vec<serde_json::Value>>,
}

#[derive(Debug, Deserialize)]
struct OkxWsArg {
    channel: String,
    #[serde(rename = "instId")]
    inst_id: String,
}

#[derive(Debug, Deserialize)]
struct OkxWsTicker {
    #[serde(rename = "instId")]
    inst_id: String,
    last: String,
    #[serde(rename = "vol24h")]
    vol_24h: String,
    #[serde(rename = "open24h")]
    open_24h: Option<String>,
    #[serde(rename = "high24h")]
    high_24h: Option<String>,
    #[serde(rename = "low24h")]
    low_24h: Option<String>,
    #[serde(rename = "bidPx")]
    bid_px: Option<String>,
    #[serde(rename = "askPx")]
    ask_px: Option<String>,
}

fn to_okx_inst_id(symbol: &str) -> Option<String> {
    crate::symbol_to_product_id(symbol)
}

fn symbol_from_inst_id(inst_id: &str) -> String {
    crate::symbol_from_product_id(inst_id)
}

pub async fn run_okx_feed(
    state: TickerState,
    order_book_state: OrderBookState,
    registry: Arc<SubscriptionRegistry>,
    order_book_registry: Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: tokio::sync::broadcast::Sender<(String, u64)>,
) {
    super::run_with_backoff::run_with_reconnect("OKX", true, || {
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

fn do_okx_subscribe(list: &[String], exchange_id: u64) -> String {
    let mut args: Vec<serde_json::Value> = Vec::new();
    for symbol in list {
        if let Some(inst_id) = to_okx_inst_id(symbol) {
            args.push(serde_json::json!({"channel": "tickers", "instId": inst_id}));
            args.push(serde_json::json!({"channel": "candle1D", "instId": inst_id}));
            args.push(serde_json::json!({"channel": "books5", "instId": inst_id}));
        }
    }
    super::logging::websocket_ready(
        "OKX",
        exchange_id,
        list.len(),
        "tickers + candle1D + books5",
    );
    serde_json::json!({"op": "subscribe", "args": args}).to_string()
}

async fn handle_okx_text(
    text: &str,
    state: &TickerState,
    order_book_state: &OrderBookState,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
) -> bool {
    let Ok(env) = serde_json::from_str::<OkxWsEnvelope>(text) else {
        return true;
    };
    let Some(arg) = env.arg else {
        return true;
    };
    let Some(data) = env.data else {
        return true;
    };
    if arg.channel == "candle1D" {
        let symbol = symbol_from_inst_id(&arg.inst_id);
        for item in data {
            if let Ok(row) = serde_json::from_value::<Vec<String>>(item)
                && row.len() > 1
            {
                let open = super::utc_midnight::parse_f64(&row[1]);
                state
                    .set_utc_midnight_price(symbol.clone(), exchange_id, open)
                    .await;
            }
        }
        return true;
    }
    if arg.channel == "books5" {
        for item in data {
            let symbol = symbol_from_inst_id(&arg.inst_id);
            let bids = parse_json_string_pair_levels(item.get("bids"));
            let asks = parse_json_string_pair_levels(item.get("asks"));
            let updated_at_ms = item
                .get("ts")
                .and_then(|v| v.as_str())
                .and_then(|v| v.parse::<i64>().ok());
            persist_spot_order_book(
                order_book_state,
                &symbol,
                exchange_id,
                &bids,
                &asks,
                updated_at_ms,
            )
            .await;
        }
        return true;
    }
    if arg.channel != "tickers" {
        return true;
    }
    for item in data {
        let Ok(t) = serde_json::from_value::<OkxWsTicker>(item) else {
            continue;
        };
        let symbol = symbol_from_inst_id(&t.inst_id);
        let last_price = super::utc_midnight::parse_f64(&t.last);
        let volume = super::utc_midnight::parse_f64(&t.vol_24h);
        let rolling_24h_open = t
            .open_24h
            .as_deref()
            .and_then(|v| v.parse::<f64>().ok())
            .filter(|v| v.is_finite() && *v > 0.0);
        let price_24h_at_midnight = state
            .get_utc_midnight_price(&symbol, exchange_id)
            .await
            .unwrap_or_else(|| rolling_24h_open.unwrap_or(last_price));
        let bid_price = t.bid_px.as_ref().map(|s| super::utc_midnight::parse_f64(s));
        let ask_price = t.ask_px.as_ref().map(|s| super::utc_midnight::parse_f64(s));
        let extended = crate::TickerExtended {
            high_24h: t.high_24h.as_deref().map(super::utc_midnight::parse_f64),
            low_24h: t.low_24h.as_deref().map(super::utc_midnight::parse_f64),
            weighted_avg_price: None,
            prev_day_close: None,
            quote_volume: None,
            num_trades: None,
            stats_open_time: None,
            stats_close_time: None,
            first_trade_id: None,
            last_trade_id: None,
            last_trade_qty: None,
            rolling_24h_open,
        };
        let ticker = Ticker24h {
            symbol: symbol.clone(),
            last_price,
            last_price_display: Some(t.last.clone()),
            volume,
            price_at_utc_midnight: Some(price_24h_at_midnight),
            bid_price,
            ask_price,
            extended: Some(extended),
        };
        state.set(symbol.clone(), exchange_id, ticker).await;
        let _ = tick_tx.send((symbol, exchange_id));
    }
    true
}

async fn connect_and_run(
    state: &TickerState,
    order_book_state: &OrderBookState,
    registry: &SubscriptionRegistry,
    order_book_registry: &OrderBookSubscriptionRegistry,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    wait_until_merged_spot_symbols(registry, order_book_registry, exchange_id).await;
    let (ws_stream, _) = connect_async(OKX_WS_URL).await?;
    let (mut write, mut read) = ws_stream.split();
    let mut subscribed: HashSet<String> = HashSet::new();
    let mut ping_tick = new_client_ping_ticker();
    ping_tick.tick().await;

    loop {
        let wanted = merged_spot_symbols(registry, order_book_registry, exchange_id).await;
        if wanted != subscribed {
            let symbols: Vec<String> = wanted.iter().cloned().collect();
            super::logging::watchlist_updated("OKX", exchange_id, &symbols);
            if !symbols.is_empty() {
                spawn_spot_midnight_fetches(
                    state.clone(),
                    exchange_id,
                    "OKX",
                    symbols.clone(),
                    |symbol| {
                        let client = OkxClient::new();
                        async move { client.get_price_at_utc_midnight(&symbol).await }
                    },
                );
                let body = do_okx_subscribe(&symbols, exchange_id);
                if write.send(text_message(body)).await.is_err() {
                    break;
                }
            }
            subscribed = wanted;
        }

        tokio::select! {
            () = registry.wait_for_change() => {}
            () = order_book_registry.wait_for_change() => {}
            _ = ping_tick.tick() => {
                if write.send(text_message("ping")).await.is_err() {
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
                if let Some(reply) = okx_ping_reply(&text) {
                    let _ = write.send(text_message(reply)).await;
                    continue;
                }
                if !handle_okx_text(&text, state, order_book_state, exchange_id, tick_tx).await {
                    break;
                }
            }
        }
    }
    Ok(())
}
