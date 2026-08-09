// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Shared WebSocket subscription handshake for stream handlers.

use super::ws;
use actix_ws::{Message, MessageStream, Session};
use futures_util::StreamExt;
use serde::de::DeserializeOwned;

/// Reads the first valid subscription JSON from the message stream; returns None on close/error.
#[allow(clippy::future_not_send)]
pub async fn read_initial_subscription<T: DeserializeOwned>(
    msg_stream: &mut MessageStream,
    session: &mut Session,
) -> Option<T> {
    loop {
        let msg = msg_stream.next().await?;
        let msg = msg.ok()?;
        match msg {
            Message::Ping(bytes) => match session.pong(&bytes).await {
                Ok(()) => {}
                Err(_) => return None,
            },
            Message::Text(text) => {
                return match serde_json::from_str::<T>(&text) {
                    Ok(sub) => Some(sub),
                    Err(error) => {
                        ws::send_ws_error(session, format!("invalid subscription: {error}")).await;
                        continue;
                    }
                };
            }
            Message::Close(_) => return None,
            _ => {}
        }
    }
}
