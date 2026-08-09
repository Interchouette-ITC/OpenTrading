// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! WebSocket handler: JSON subscription on first text frame, then order book snapshots on feed updates.

use crate::error::ApiError;
use crate::routes::handlers::ws;
use crate::routes::handlers::ws_subscription;
use crate::server::AppState;
use actix_web::{HttpRequest, Result as ActixResult, get, web::Data, web::Payload};
use actix_ws::Message;
use futures_util::StreamExt;
use open_trading_exchange::{ConnectionId, InstrumentKey, MarketType};
use serde::Deserialize;
use shared::markets::orderbook::exchange_supports_order_book;
use std::sync::Arc;
use std::sync::atomic::Ordering;

type OrderBookSession = actix_ws::Session;
type OrderBookMessageStream = actix_ws::MessageStream;

#[derive(Clone, Debug, Deserialize)]
pub struct OrderBookSubscription {
    pub symbol: String,
    pub exchange_id: u64,
    #[serde(default)]
    pub market_type: Option<String>,
    #[serde(default)]
    pub depth: Option<u16>,
}

fn subscription_key(sub: &OrderBookSubscription) -> InstrumentKey {
    InstrumentKey {
        symbol: sub.symbol.trim().to_lowercase(),
        exchange_id: sub.exchange_id,
        market_type: MarketType::parse(sub.market_type.as_deref()),
    }
}

fn key_matches(sub: &OrderBookSubscription, key: &InstrumentKey) -> bool {
    subscription_key(sub) == *key
}

/// On drop, removes the connection from the order book subscription registry.
struct OrderBookSubscriptionGuard {
    registry: Arc<open_trading_exchange::OrderBookSubscriptionRegistry>,
    conn_id: ConnectionId,
}

impl Drop for OrderBookSubscriptionGuard {
    fn drop(&mut self) {
        let registry = Arc::clone(&self.registry);
        let conn_id = self.conn_id;
        actix_web::rt::spawn(async move {
            registry.remove_connection(conn_id).await;
        });
    }
}

async fn load_live_orderbook(
    state: &AppState,
    sub: &OrderBookSubscription,
) -> Result<Option<serde_json::Value>, ApiError> {
    shared::markets::market_orderbook_live_response(
        shared::markets::MarketOrderbookParams {
            exchange_id: sub.exchange_id,
            symbol: sub.symbol.clone(),
            market_type: sub.market_type.clone(),
            depth: sub.depth,
        },
        state.order_book_state.as_ref(),
        Some(state.order_book_subscription_registry.as_ref()),
    )
    .await
    .map_err(|error| match error {
        shared::markets::MarketError::BadRequest(message) => ApiError::BadRequest(message),
        shared::markets::MarketError::Exchange(exchange_error) => {
            ApiError::Exchange(exchange_error)
        }
    })
}

async fn send_orderbook(session: &mut OrderBookSession, book: serde_json::Value) -> bool {
    let body = serde_json::json!({
        "type": "orderbook",
        "book": book,
    })
    .to_string();
    session.text(body).await.is_ok()
}

/// `actix_ws::MessageStream` and `Session` are not `Send`.
#[allow(clippy::future_not_send)]
async fn run_orderbook_stream_session(
    state: Arc<AppState>,
    mut session: OrderBookSession,
    mut msg_stream: OrderBookMessageStream,
    conn_id: ConnectionId,
) {
    let Some(subscription) = ws_subscription::read_initial_subscription::<OrderBookSubscription>(
        &mut msg_stream,
        &mut session,
    )
    .await
    else {
        return;
    };

    if !exchange_supports_order_book(subscription.exchange_id) {
        ws::send_ws_error(
            &mut session,
            "Order book depth is not available for this exchange",
        )
        .await;
        let _ = session.close(None).await;
        return;
    }

    let instrument = subscription_key(&subscription);
    state
        .order_book_subscription_registry
        .set_connection(conn_id, std::slice::from_ref(&instrument))
        .await;

    if let Ok(Some(initial)) = load_live_orderbook(state.as_ref(), &subscription).await
        && !send_orderbook(&mut session, initial).await
    {
        return;
    }

    let mut book_rx = state.order_book_state.subscribe();

    loop {
        tokio::select! {
            key = book_rx.recv() => {
                match key {
                    Ok(key) if key_matches(&subscription, &key) => {
                        if let Ok(Some(book)) = load_live_orderbook(state.as_ref(), &subscription).await
                            && !send_orderbook(&mut session, book).await {
                                return;
                            }
                    }
                    Ok(_) | Err(tokio::sync::broadcast::error::RecvError::Lagged(_)) => {}
                    Err(tokio::sync::broadcast::error::RecvError::Closed) => return,
                }
            }
            msg = msg_stream.next() => {
                let Some(msg) = msg else {
                    break;
                };
                let Ok(msg) = msg else {
                    break;
                };
                match msg {
                    Message::Ping(bytes) => match session.pong(&bytes).await {
                        Ok(()) => {}
                        Err(_) => return,
                    },
                    Message::Close(_) => break,
                    _ => {}
                }
            }
        }
    }

    let _ = session.close(None).await;
}

/// `HttpRequest` and `Payload` (`actix_web`) are not `Send`.
#[allow(clippy::future_not_send)]
#[get("/markets/orderbook/stream")]
pub async fn market_orderbook_stream(
    state: Data<AppState>,
    req: HttpRequest,
    body: Payload,
) -> ActixResult<impl actix_web::Responder> {
    if let Some(response) = ws::service_unavailable_if_rest(
        state.force_rest_mode,
        "Order book stream disabled (FORCE_REST_MODE)",
    ) {
        return Ok(response);
    }

    let (response, session, msg_stream) = actix_ws::handle(&req, body)?;
    let state_inner = state.into_inner();
    let conn_id = state_inner
        .next_connection_id
        .fetch_add(1, Ordering::Relaxed);
    let guard = OrderBookSubscriptionGuard {
        registry: Arc::clone(&state_inner.order_book_subscription_registry),
        conn_id,
    };

    actix_web::rt::spawn(async move {
        let _guard = guard;
        run_orderbook_stream_session(state_inner, session, msg_stream, conn_id).await;
    });

    Ok(response)
}
