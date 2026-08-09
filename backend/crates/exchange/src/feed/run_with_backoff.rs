// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Shared reconnect loop with backoff for WebSocket feeds.

use super::constants::RECONNECT_BACKOFF;
use std::future::Future;
use std::time::Duration;

/// Runs `connect_and_run` in a loop; on return (Ok or Err) waits with exponential backoff then retries.
/// When `delay_after_ok` is false, only waits after `Err` (e.g. `KuCoin` clean disconnect reconnects immediately).
pub async fn run_with_reconnect<F, Fut>(
    name: &'static str,
    delay_after_ok: bool,
    mut connect_and_run: F,
) where
    F: FnMut() -> Fut,
    Fut: Future<Output = Result<(), Box<dyn std::error::Error + Send + Sync>>> + Send,
{
    let mut backoff_index = 0usize;
    loop {
        let result = connect_and_run().await;
        if let Err(e) = &result {
            tracing::error!("{name} feed disconnected: {e}");
        }
        if delay_after_ok || result.is_err() {
            let delay = RECONNECT_BACKOFF[backoff_index.min(RECONNECT_BACKOFF.len() - 1)];
            backoff_index = (backoff_index + 1).min(RECONNECT_BACKOFF.len() - 1);
            tracing::debug!("{name} feed: reconnecting in {delay}s");
            tokio::time::sleep(Duration::from_secs(delay)).await;
        }
    }
}
