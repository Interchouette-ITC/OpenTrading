// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Hyperliquid perpetual WebSocket feed (`activeAssetCtx` + `bbo` + `l2Book`).

use super::orderbook_subscription::OrderBookSubscriptionRegistry;
use super::state::{OrderBookState, TickerState};
use super::subscription::SubscriptionRegistry;
use super::subscription_union::{merged_symbols_for_market, wait_until_merged_symbols_for_market};
use super::utc_midnight::spawn_perpetual_midnight_fetches;
use super::ws_keepalive::{
    hyperliquid_ping_body, is_hyperliquid_pong, new_client_ping_ticker, reply_protocol_ping,
    text_message,
};
use crate::common::order_book::{FEED_ORDERBOOK_MAX_DEPTH, from_sorted_sides};
use crate::hyperliquid::{HyperliquidClient, canonical_to_coin, coin_to_canonical};
use crate::instrument::InstrumentKey;
use crate::{MarketType, Ticker24h, TickerExtended};
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use std::collections::HashSet;
use std::sync::Arc;
use tokio_tungstenite::{connect_async, tungstenite::Message};

const HYPERLIQUID_WS_URL: &str = "wss://api.hyperliquid.xyz/ws";

#[derive(Debug, Deserialize)]
struct WsEnvelope {
    channel: Option<String>,
    data: Option<serde_json::Value>,
}

#[derive(Debug, Deserialize)]
struct WsActiveAssetCtx {
    coin: String,
    ctx: serde_json::Value,
}

fn ctx_f64(ctx: &serde_json::Value, camel_key: &str) -> Option<f64> {
    let v = ctx.get(camel_key)?;
    match v {
        serde_json::Value::Number(number) => number.as_f64().filter(|value| value.is_finite()),
        serde_json::Value::String(text) => {
            let trimmed = text.trim();
            if trimmed.is_empty() {
                None
            } else {
                trimmed
                    .parse::<f64>()
                    .ok()
                    .filter(|value| value.is_finite())
            }
        }
        _ => None,
    }
}

#[derive(Debug, Deserialize)]
struct WsBbo {
    coin: String,
    bbo: [Option<WsLevel>; 2],
}

#[derive(Debug, Deserialize)]
struct WsLevel {
    px: String,
    sz: Option<String>,
}

#[derive(Debug, Deserialize)]
struct WsL2Book {
    coin: String,
    levels: Vec<Vec<WsLevel>>,
    time: Option<i64>,
}

pub async fn run_hyperliquid_feed(
    state: TickerState,
    order_book_state: OrderBookState,
    registry: Arc<SubscriptionRegistry>,
    order_book_registry: Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: tokio::sync::broadcast::Sender<(String, u64)>,
) {
    super::run_with_backoff::run_with_reconnect("Hyperliquid", false, || {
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

fn do_hyperliquid_subscribe(list: &[String], exchange_id: u64) -> Vec<String> {
    super::logging::websocket_ready(
        "Hyperliquid",
        exchange_id,
        list.len(),
        "activeAssetCtx + bbo + l2Book",
    );
    list.iter()
        .filter_map(|symbol| canonical_to_coin(symbol).ok())
        .flat_map(|coin| {
            [
                serde_json::json!({
                    "method": "subscribe",
                    "subscription": { "type": "activeAssetCtx", "coin": coin }
                })
                .to_string(),
                serde_json::json!({
                    "method": "subscribe",
                    "subscription": { "type": "bbo", "coin": coin }
                })
                .to_string(),
                serde_json::json!({
                    "method": "subscribe",
                    "subscription": { "type": "l2Book", "coin": coin }
                })
                .to_string(),
            ]
        })
        .collect()
}

fn parse_l2_side(levels: &[WsLevel]) -> Vec<(f64, f64)> {
    levels
        .iter()
        .filter_map(|level| {
            let price = parse_level_px(&level.px)?;
            let quantity = level
                .sz
                .as_deref()
                .and_then(parse_level_px)
                .filter(|value| *value > 0.0)?;
            Some((price, quantity))
        })
        .collect()
}

async fn persist_l2_book(order_book_state: &OrderBookState, exchange_id: u64, book: &WsL2Book) {
    let bids = book
        .levels
        .first()
        .map_or_else(Vec::new, |levels| parse_l2_side(levels));
    let asks = book
        .levels
        .get(1)
        .map_or_else(Vec::new, |levels| parse_l2_side(levels));
    let canonical = coin_to_canonical(&book.coin);
    let snapshot = from_sorted_sides(&bids, &asks, FEED_ORDERBOOK_MAX_DEPTH, book.time);
    let key = InstrumentKey {
        symbol: canonical.to_lowercase(),
        exchange_id,
        market_type: MarketType::Perpetual,
    };
    order_book_state.set_for(key, snapshot).await;
}

async fn handle_hyperliquid_text(
    text: &str,
    state: &TickerState,
    order_book_state: &OrderBookState,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
    bbo_by_coin: &mut std::collections::HashMap<String, (Option<f64>, Option<f64>)>,
) -> bool {
    let Ok(msg) = serde_json::from_str::<WsEnvelope>(text) else {
        return true;
    };
    let Some(channel) = msg.channel else {
        return true;
    };
    if channel == "subscriptionResponse" {
        return true;
    }
    let Some(data) = msg.data else {
        return true;
    };
    if channel == "bbo" {
        if let Ok(bbo) = serde_json::from_value::<WsBbo>(data) {
            let bid = bbo.bbo[0]
                .as_ref()
                .and_then(|level| parse_level_px(&level.px));
            let ask = bbo.bbo[1]
                .as_ref()
                .and_then(|level| parse_level_px(&level.px));
            bbo_by_coin.insert(bbo.coin.clone(), (bid, ask));
            if let Ok(symbol) =
                apply_bbo_update(state, exchange_id, &bbo.coin, bid, ask, tick_tx).await
            {
                let _ = tick_tx.send((symbol, exchange_id));
            }
        }
        return true;
    }
    if channel == "l2Book" {
        if let Ok(book) = serde_json::from_value::<WsL2Book>(data) {
            persist_l2_book(order_book_state, exchange_id, &book).await;
        }
        return true;
    }
    if channel != "activeAssetCtx" {
        return true;
    }
    let Ok(ctx_msg) = serde_json::from_value::<WsActiveAssetCtx>(data) else {
        return true;
    };
    let canonical = coin_to_canonical(&ctx_msg.coin);
    let key = InstrumentKey {
        symbol: canonical.to_lowercase(),
        exchange_id,
        market_type: MarketType::Perpetual,
    };
    let (bid, ask) = bbo_by_coin
        .get(&ctx_msg.coin)
        .copied()
        .unwrap_or((None, None));
    let mark_px = ctx_f64(&ctx_msg.ctx, "markPx");
    let mid_px = ctx_f64(&ctx_msg.ctx, "midPx");
    let prev_day_px = ctx_f64(&ctx_msg.ctx, "prevDayPx");
    let day_ntl_vlm = ctx_f64(&ctx_msg.ctx, "dayNtlVlm");
    let day_base_vlm = ctx_f64(&ctx_msg.ctx, "dayBaseVlm");
    let last_price = mark_px.or(mid_px).unwrap_or(0.0);
    let quote_volume = day_ntl_vlm.unwrap_or(0.0);
    let base_volume = day_base_vlm.unwrap_or(0.0);
    let price_at_utc_midnight = state.get_utc_midnight_price_for(&key).await.or(prev_day_px);
    let existing = state.get_for(&key).await;
    let (high_24h, low_24h) = existing
        .as_ref()
        .and_then(|ticker| ticker.extended.as_ref())
        .map_or((None, None), |extended| {
            (extended.high_24h, extended.low_24h)
        });
    let ticker = Ticker24h {
        symbol: canonical.clone(),
        last_price,
        last_price_display: mark_px.map(|value| value.to_string()),
        volume: base_volume,
        price_at_utc_midnight,
        bid_price: bid,
        ask_price: ask,
        extended: Some(TickerExtended {
            high_24h,
            low_24h,
            weighted_avg_price: None,
            prev_day_close: prev_day_px,
            quote_volume: Some(quote_volume),
            num_trades: None,
            stats_open_time: None,
            stats_close_time: None,
            first_trade_id: None,
            last_trade_id: None,
            last_trade_qty: None,
            rolling_24h_open: prev_day_px,
        }),
    };
    state.set_for(key, ticker).await;
    let _ = tick_tx.send((canonical, exchange_id));
    true
}

async fn apply_bbo_update(
    state: &TickerState,
    exchange_id: u64,
    coin: &str,
    bid: Option<f64>,
    ask: Option<f64>,
    _tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
) -> Result<String, ()> {
    let canonical = coin_to_canonical(coin);
    let key = InstrumentKey {
        symbol: canonical.to_lowercase(),
        exchange_id,
        market_type: MarketType::Perpetual,
    };
    let Some(mut ticker) = state.get_for(&key).await else {
        return Err(());
    };
    ticker.bid_price = bid;
    ticker.ask_price = ask;
    state.set_for(key, ticker).await;
    Ok(canonical)
}

fn parse_level_px(px: &str) -> Option<f64> {
    let parsed = px.parse::<f64>().ok()?;
    parsed.is_finite().then_some(parsed)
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
    let (ws_stream, _) = connect_async(HYPERLIQUID_WS_URL).await?;
    let (mut write, mut read) = ws_stream.split();
    let mut subscribed: HashSet<String> = HashSet::new();
    let mut bbo_by_coin: std::collections::HashMap<String, (Option<f64>, Option<f64>)> =
        std::collections::HashMap::new();
    let mut ping_tick = new_client_ping_ticker();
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
            let symbols: Vec<String> = wanted.iter().cloned().collect();
            super::logging::watchlist_updated("Hyperliquid", exchange_id, &symbols);
            if !symbols.is_empty() {
                spawn_perpetual_midnight_fetches(
                    state.clone(),
                    exchange_id,
                    "Hyperliquid",
                    symbols.clone(),
                    |symbol| {
                        let client = HyperliquidClient::new();
                        async move { client.get_price_at_utc_midnight(&symbol).await }
                    },
                );
                for body in do_hyperliquid_subscribe(&symbols, exchange_id) {
                    if write.send(text_message(body)).await.is_err() {
                        break;
                    }
                }
            }
            subscribed = wanted;
        }

        tokio::select! {
            () = registry.wait_for_change() => {}
            () = order_book_registry.wait_for_change() => {}
            _ = ping_tick.tick() => {
                if write.send(text_message(hyperliquid_ping_body())).await.is_err() {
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
                if is_hyperliquid_pong(&text) {
                    continue;
                }
                if !handle_hyperliquid_text(
                    &text,
                    state,
                    order_book_state,
                    exchange_id,
                    tick_tx,
                    &mut bbo_by_coin,
                )
                .await
                {
                    break;
                }
            }
        }
    }
    Ok(())
}
