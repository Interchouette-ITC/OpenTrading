// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

use crate::constants::{
    OHLC_CLOSE_RETRY, OHLC_CLOSE_RETRY_BUDGET, delay_until_ohlc_close_fetch,
    expected_forming_open_time_ms, ohlc_refresh_interval_for,
};
use crate::error::ApiError;
use crate::routes::handlers::ws;
use crate::routes::handlers::ws_subscription;
use crate::server::AppState;
use crate::utils;
use actix_web::{HttpRequest, Result as ActixResult, get, web::Data, web::Payload};
use actix_ws::Message;
use futures_util::StreamExt;
use serde::Deserialize;
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};

type OhlcSession = actix_ws::Session;
type OhlcMessageStream = actix_ws::MessageStream;

#[derive(Clone, Debug, Deserialize)]
pub struct OhlcSubscription {
    pub symbol: String,
    pub exchange_id: u64,
    pub interval: String,
    pub limit: u16,
}

#[derive(serde::Serialize)]
struct OhlcCandlePayload {
    open_time: i64,
    open: f64,
    high: f64,
    low: f64,
    close: f64,
    volume: f64,
}

#[derive(serde::Serialize)]
struct OhlcSnapshotPayload {
    r#type: &'static str,
    candles: Vec<OhlcCandlePayload>,
}

async fn load_ohlc_for_subscription(
    state: &AppState,
    sub: &OhlcSubscription,
) -> Result<Vec<OhlcCandlePayload>, ApiError> {
    let exchange_id = sub.exchange_id;
    let client = state.get_exchange_client(exchange_id)?;

    let mut candles = shared::markets::get_ohlc(
        client.as_ref(),
        &sub.symbol,
        &sub.interval,
        sub.limit,
        exchange_id,
    )
    .await
    .map_err(|e| match e {
        shared::markets::MarketError::BadRequest(msg) => ApiError::BadRequest(msg),
        shared::markets::MarketError::Exchange(ex) => ApiError::Exchange(ex),
    })?;

    candles.sort_by_key(|c| c.open_time);
    candles = utils::trim_to_last(candles, sub.limit as usize);

    Ok(candles
        .into_iter()
        .map(|c| OhlcCandlePayload {
            open_time: c.open_time,
            open: c.open,
            high: c.high,
            low: c.low,
            close: c.close,
            volume: c.volume,
        })
        .collect())
}

/// Sends a snapshot payload; returns false if the send failed.
async fn send_snapshot(session: &mut OhlcSession, candles: Vec<OhlcCandlePayload>) -> bool {
    let payload = OhlcSnapshotPayload {
        r#type: "snapshot",
        candles,
    };
    session
        .text(serde_json::to_string(&payload).unwrap_or_default())
        .await
        .is_ok()
}

fn unix_secs_now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs())
}

/// Loads OHLC and pushes a snapshot; returns false if the send failed.
async fn push_ohlc_snapshot(
    state: &AppState,
    subscription: &OhlcSubscription,
    session: &mut OhlcSession,
) -> bool {
    match load_ohlc_for_subscription(state, subscription).await {
        Ok(candles) => send_snapshot(session, candles).await,
        Err(_) => true,
    }
}

/// Close-aligned push: retry until the forming bar rolls, or the retry budget ends.
async fn push_ohlc_after_close(
    state: &AppState,
    subscription: &OhlcSubscription,
    session: &mut OhlcSession,
) -> bool {
    let expected_open = expected_forming_open_time_ms(&subscription.interval, unix_secs_now());
    let deadline = tokio::time::Instant::now() + OHLC_CLOSE_RETRY_BUDGET;

    loop {
        if let Ok(candles) = load_ohlc_for_subscription(state, subscription).await {
            let forming_open = candles.last().map(|c| c.open_time);
            if !send_snapshot(session, candles).await {
                return false;
            }
            match expected_open {
                None => return true,
                Some(expected) if forming_open.is_some_and(|open| open >= expected) => {
                    return true;
                }
                Some(_) => {}
            }
        }
        if tokio::time::Instant::now() >= deadline {
            return true;
        }
        tokio::time::sleep(OHLC_CLOSE_RETRY).await;
    }
}

/// `actix_ws::MessageStream` and `Session` are not `Send`.
#[allow(clippy::future_not_send)]
async fn run_ohlc_stream_session(
    state_inner: Arc<AppState>,
    mut session: OhlcSession,
    mut msg_stream: OhlcMessageStream,
) {
    let Some(subscription) = ws_subscription::read_initial_subscription::<OhlcSubscription>(
        &mut msg_stream,
        &mut session,
    )
    .await
    else {
        return;
    };

    match load_ohlc_for_subscription(state_inner.as_ref(), &subscription).await {
        Ok(candles) => {
            if !send_snapshot(&mut session, candles).await {
                return;
            }
        }
        Err(e) => {
            let _ = session
                .text(
                    serde_json::json!({
                        "type": "error",
                        "error": e.to_string()
                    })
                    .to_string(),
                )
                .await;
            let _ = session.close(None).await;
            return;
        }
    }

    let mid_period = ohlc_refresh_interval_for(&subscription.interval);
    // First mid-bar tick must not fire immediately; tokio::interval's first tick is instant.
    let mut mid_ticker =
        tokio::time::interval_at(tokio::time::Instant::now() + mid_period, mid_period);
    mid_ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);

    let mut close_at = tokio::time::Instant::now()
        + delay_until_ohlc_close_fetch(&subscription.interval, unix_secs_now());

    loop {
        tokio::select! {
            () = tokio::time::sleep_until(close_at) => {
                if !push_ohlc_after_close(state_inner.as_ref(), &subscription, &mut session).await {
                    return;
                }
                close_at = tokio::time::Instant::now()
                    + delay_until_ohlc_close_fetch(&subscription.interval, unix_secs_now());
            }
            _ = mid_ticker.tick() => {
                if !push_ohlc_snapshot(state_inner.as_ref(), &subscription, &mut session).await {
                    return;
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
#[get("/markets/ohlc/stream")]
pub async fn market_ohlc_stream(
    state: Data<AppState>,
    req: HttpRequest,
    body: Payload,
) -> ActixResult<impl actix_web::Responder> {
    if let Some(r) = ws::service_unavailable_if_rest(
        state.force_rest_mode,
        "OHLC stream disabled (FORCE_REST_MODE)",
    ) {
        return Ok(r);
    }

    let (response, session, msg_stream) = actix_ws::handle(&req, body)?;
    let state_inner = state.into_inner();

    actix_web::rt::spawn(run_ohlc_stream_session(state_inner, session, msg_stream));

    Ok(response)
}
