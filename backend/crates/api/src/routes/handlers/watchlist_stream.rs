// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Upgrade endpoint: first text frame = subscription list (symbol, `exchange_id`); replies with one snapshot then further snapshots on feed ticks, rate-limited.

use crate::routes::handlers::ws;
use crate::server::AppState;
use actix_web::{HttpRequest, Result as ActixResult, get, web::Data, web::Payload};
use actix_ws::Message;
use futures_util::StreamExt;
use open_trading_exchange::ConnectionId;
use open_trading_exchange::MarketType;
use serde::Deserialize;
use std::sync::Arc;
use std::sync::atomic::Ordering;
use std::time::Duration;
use tokio::time::Instant;

use crate::constants::PUSH_THROTTLE_MS;

/// One watchlist stream subscription entry; deserialized from the first text frame.
#[derive(Clone, Debug, Deserialize)]
pub struct WatchlistSubscriptionItem {
    pub symbol: String,
    pub exchange_id: u64,
    #[serde(default)]
    pub market_type: Option<String>,
}

/// Optional extended ticker fields from the feed (e.g. `rolling_24h_open`). bid/ask are top-level.
#[derive(serde::Serialize)]
struct RawPricePayloadExtended {
    #[serde(skip_serializing_if = "Option::is_none")]
    rolling_24h_open: Option<f64>,
}

/// One row: symbol, `exchange_id`, `last_price`, `price_at_utc_midnight` (fixed; 0 when feed gives none), volume, bid/ask from WS, optional extended fields.
#[derive(serde::Serialize)]
struct RawPricePayload {
    symbol: String,
    exchange_id: u64,
    last_price: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    last_price_display: Option<String>,
    price_at_utc_midnight: f64,
    volume: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    bid_price: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    ask_price: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    extended: Option<RawPricePayloadExtended>,
}

/// Returns one `RawPricePayload` per (symbol, `exchange_id`) present in `ticker_state`.
async fn fetch_price_payloads_from_state(
    items: &[WatchlistSubscriptionItem],
    ticker_state: &open_trading_exchange::TickerState,
) -> Vec<RawPricePayload> {
    let keys: Vec<(String, u64, MarketType)> = items
        .iter()
        .map(|i| {
            (
                i.symbol.clone(),
                i.exchange_id,
                MarketType::parse(i.market_type.as_deref()),
            )
        })
        .collect();
    let mut payloads = Vec::with_capacity(items.len());
    for (item, (symbol, exchange_id, market_type)) in items.iter().zip(keys) {
        let Some((resolved_type, t)) = ticker_state
            .get_with_market_type_fallback(&symbol, exchange_id, market_type)
            .await
        else {
            continue;
        };
        let _ = resolved_type;
        let price_at_utc_midnight = t.price_at_utc_midnight.unwrap_or(0.0);
        let extended = t.extended.as_ref().map(|e| RawPricePayloadExtended {
            rolling_24h_open: e.rolling_24h_open,
        });
        payloads.push(RawPricePayload {
            symbol: item.symbol.clone(),
            exchange_id: item.exchange_id,
            last_price: t.last_price,
            last_price_display: t.last_price_display.clone(),
            price_at_utc_midnight,
            volume: t.volume,
            bid_price: t.bid_price,
            ask_price: t.ask_price,
            extended,
        });
    }
    payloads
}

/// On drop, removes `conn_id` from the subscription registry.
struct SubscriptionGuard {
    registry: Arc<open_trading_exchange::SubscriptionRegistry>,
    conn_id: ConnectionId,
}

impl Drop for SubscriptionGuard {
    fn drop(&mut self) {
        let registry = Arc::clone(&self.registry);
        let conn_id = self.conn_id;
        actix_web::rt::spawn(async move {
            registry.remove_connection(conn_id).await;
        });
    }
}

/// Applies subscription, notifies registry, sends "subscribed" and first "prices" if any. Returns false if session send failed.
async fn apply_subscription_and_send_snapshot(
    items: &[WatchlistSubscriptionItem],
    session: &mut actix_ws::Session,
    subscription_registry: &Arc<open_trading_exchange::SubscriptionRegistry>,
    ticker_state: &Arc<open_trading_exchange::TickerState>,
    conn_id: ConnectionId,
) -> bool {
    let keys: Vec<(String, u64)> = items
        .iter()
        .map(|i| (i.symbol.clone(), i.exchange_id))
        .collect();
    subscription_registry.set_connection(conn_id, &keys).await;
    if session
        .text(serde_json::json!({ "type": "subscribed", "count": items.len() }).to_string())
        .await
        .is_err()
    {
        return false;
    }
    let payloads = fetch_price_payloads_from_state(items, ticker_state.as_ref()).await;
    if payloads.is_empty() {
        return true;
    }
    let body = serde_json::json!({
        "type": "prices",
        "items": payloads,
        "count": payloads.len()
    })
    .to_string();
    session.text(body).await.is_ok()
}

/// If (symbol, `exchange_id`) is in items and throttle elapsed, fetches and sends prices; returns new `last_push_at`.
async fn maybe_push_prices(
    items: &[WatchlistSubscriptionItem],
    symbol: &str,
    exchange_id: u64,
    last_push_at: Option<Instant>,
    session: &mut actix_ws::Session,
    ticker_state: &open_trading_exchange::TickerState,
) -> Option<Instant> {
    let in_sub = items
        .iter()
        .any(|i| i.symbol.eq_ignore_ascii_case(symbol) && i.exchange_id == exchange_id);
    if !in_sub {
        return last_push_at;
    }
    let throttle_elapsed =
        last_push_at.is_none_or(|t| t.elapsed() >= Duration::from_millis(PUSH_THROTTLE_MS));
    if !throttle_elapsed {
        return last_push_at;
    }
    let payloads = fetch_price_payloads_from_state(items, ticker_state).await;
    if payloads.is_empty() {
        return last_push_at;
    }
    let body = serde_json::json!({
        "type": "prices",
        "items": payloads,
        "count": payloads.len()
    })
    .to_string();
    if session.text(body).await.is_err() {
        return last_push_at;
    }
    Some(Instant::now())
}

/// Upgrades the request; first text frame sets subscription and triggers one snapshot; then sends snapshots on `tick_rx`, rate-limited by `PUSH_THROTTLE_MS`.
/// Returns 503 when `force_rest_mode` is true.
/// `HttpRequest` and `Payload` (`actix_web`) are not `Send`.
#[allow(clippy::future_not_send)]
#[get("/watchlist/stream")]
pub async fn watchlist_stream(
    state: Data<AppState>,
    req: HttpRequest,
    body: Payload,
) -> ActixResult<impl actix_web::Responder> {
    if let Some(r) = ws::service_unavailable_if_rest(
        state.force_rest_mode,
        "Watchlist stream disabled (FORCE_REST_MODE)",
    ) {
        return Ok(r);
    }
    let (response, mut session, mut msg_stream) = actix_ws::handle(&req, body)?;
    let ticker_state = Arc::clone(&state.ticker_state);
    let subscription_registry = Arc::clone(&state.subscription_registry);
    let mut tick_rx = state.tick_tx.subscribe();
    let conn_id = state.next_connection_id.fetch_add(1, Ordering::Relaxed);
    let guard = SubscriptionGuard {
        registry: Arc::clone(&subscription_registry),
        conn_id,
    };

    actix_web::rt::spawn(async move {
        let _guard = guard;
        let mut subscription: Option<Vec<WatchlistSubscriptionItem>> = None;
        let mut last_push_at: Option<Instant> = None;

        loop {
            tokio::select! {
                msg = msg_stream.next() => {
                    let Some(msg) = msg else { break };
                    let Ok(msg) = msg else { break };
                    match msg {
                        Message::Ping(bytes) => match session.pong(&bytes).await {
                            Ok(()) => {}
                            Err(_) => return,
                        },
                        Message::Text(text) => {
                            match serde_json::from_str::<Vec<WatchlistSubscriptionItem>>(&text) {
                                Ok(items) => {
                                    subscription = Some(items.clone());
                                    if !apply_subscription_and_send_snapshot(
                                        &items,
                                        &mut session,
                                        &subscription_registry,
                                        &ticker_state,
                                        conn_id,
                                    )
                                    .await
                                    {
                                        return;
                                    }
                                    last_push_at = Some(Instant::now());
                                }
                                Err(e) => {
                                    ws::send_ws_error(&mut session, format!("invalid watchlist: {e}"))
                                        .await;
                                }
                            }
                        }
                        Message::Close(_) => break,
                        _ => {}
                    }
                }
                tick = tick_rx.recv() => {
                    let Ok((symbol, exchange_id)) = tick else { continue };
                    let Some(ref items) = subscription else { continue };
                    last_push_at = maybe_push_prices(
                        items,
                        &symbol,
                        exchange_id,
                        last_push_at,
                        &mut session,
                        ticker_state.as_ref(),
                    )
                    .await;
                }
            }
        }

        let _ = session.close(None).await;
    });

    Ok(response)
}
