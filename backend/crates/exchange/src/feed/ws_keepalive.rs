// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Shared WebSocket keepalive helpers for exchange feeds.

use futures_util::SinkExt;
use std::time::Duration;
use tokio::time::{Interval, MissedTickBehavior};
use tokio_tungstenite::tungstenite::{Bytes, Message, Utf8Bytes};

/// Client-initiated ping interval; covers Bybit (20s), OKX (<30s), Hyperliquid (<60s).
pub const WS_CLIENT_PING_INTERVAL_SECS: u64 = 20;

/// Text WebSocket frame from a string-like payload.
#[must_use]
pub fn text_message(s: impl Into<Utf8Bytes>) -> Message {
    Message::Text(s.into())
}

/// Empty protocol ping frame.
#[must_use]
pub const fn empty_ping() -> Message {
    Message::Ping(Bytes::new())
}

/// Interval tick for proactive client ping messages in feed `select!` loops.
pub fn new_client_ping_ticker() -> Interval {
    let mut tick = tokio::time::interval(Duration::from_secs(WS_CLIENT_PING_INTERVAL_SECS));
    tick.set_missed_tick_behavior(MissedTickBehavior::Skip);
    tick
}

/// Replies to a WebSocket protocol-level ping frame.
pub async fn reply_protocol_ping<S>(write: &mut S, data: Bytes) -> bool
where
    S: SinkExt<Message> + Unpin,
    S::Error: std::fmt::Debug,
{
    write.send(Message::Pong(data)).await.is_ok()
}

/// OKX application-level ping (plain text, not a protocol frame).
pub fn okx_ping_reply(text: &str) -> Option<&'static str> {
    if text.trim() == "ping" {
        Some("pong")
    } else {
        None
    }
}

/// Bybit heartbeat request body.
pub fn bybit_ping_body() -> String {
    r#"{"op":"ping"}"#.to_string()
}

/// Hyperliquid heartbeat request body.
pub fn hyperliquid_ping_body() -> String {
    r#"{"method":"ping"}"#.to_string()
}

/// Kraken v2 application-level ping body.
pub fn kraken_ping_body(req_id: u64) -> String {
    serde_json::json!({ "method": "ping", "req_id": req_id }).to_string()
}

/// Returns true when the frame is Hyperliquid's pong response to `{"method":"ping"}`.
pub fn is_hyperliquid_pong(text: &str) -> bool {
    serde_json::from_str::<serde_json::Value>(text)
        .is_ok_and(|value| value.get("channel").and_then(serde_json::Value::as_str) == Some("pong"))
}

#[cfg(test)]
mod tests {
    use super::{
        bybit_ping_body, hyperliquid_ping_body, is_hyperliquid_pong, kraken_ping_body,
        okx_ping_reply,
    };

    #[test]
    fn okx_ping_reply_matches_plain_text_ping() {
        assert_eq!(okx_ping_reply("ping"), Some("pong"));
        assert_eq!(okx_ping_reply(" ping \n"), Some("pong"));
        assert_eq!(okx_ping_reply(r#"{"event":"subscribe"}"#), None);
    }

    #[test]
    fn exchange_ping_bodies_are_valid_json() {
        let _: serde_json::Value = serde_json::from_str(&bybit_ping_body()).expect("bybit");
        let _: serde_json::Value = serde_json::from_str(&hyperliquid_ping_body()).expect("hl");
        let _: serde_json::Value = serde_json::from_str(&kraken_ping_body(7)).expect("kraken");
    }

    #[test]
    fn hyperliquid_pong_detected() {
        assert!(is_hyperliquid_pong(r#"{"channel":"pong"}"#));
        assert!(!is_hyperliquid_pong(r#"{"channel":"l2Book"}"#));
    }
}
