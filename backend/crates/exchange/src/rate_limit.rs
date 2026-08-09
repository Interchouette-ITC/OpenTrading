// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Simple in-memory rate limiter using token bucket algorithm.

use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::Mutex;

/// Refill interval for token bucket (milliseconds).
const REFILL_INTERVAL_MS: u64 = 100;

/// Token bucket rate limiter.
pub struct RateLimiter {
    capacity: u32,
    tokens: Arc<Mutex<u32>>,
    refill_interval: Duration,
    tokens_per_refill: u32,
    last_refill: Arc<Mutex<Instant>>,
}

impl RateLimiter {
    /// Create a new rate limiter.
    ///
    /// # Arguments
    ///
    /// * `capacity` - Maximum number of tokens (burst capacity)
    /// * `tokens_per_second` - Rate of token refill per second
    #[must_use]
    pub fn new(capacity: u32, tokens_per_second: f64) -> Self {
        let refill_interval = Duration::from_millis(REFILL_INTERVAL_MS);
        let val = (tokens_per_second * refill_interval.as_secs_f64())
            .max(1.0)
            .round()
            .clamp(0.0, f64::from(u32::MAX));
        // Bounded conversion: val is in [0, u32::MAX], so truncation/sign loss cannot occur.
        #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
        let tokens_per_refill = (val as u32).max(1);

        Self {
            capacity,
            tokens: Arc::new(Mutex::new(capacity)),
            refill_interval,
            tokens_per_refill,
            last_refill: Arc::new(Mutex::new(Instant::now())),
        }
    }

    /// Wait until a token is available, then consume it.
    pub async fn acquire(&self) {
        loop {
            let mut tokens = self.tokens.lock().await;
            let mut last_refill = self.last_refill.lock().await;

            // Refill tokens based on elapsed time
            let now = Instant::now();
            let elapsed = now.duration_since(*last_refill);
            if elapsed >= self.refill_interval {
                let refills = elapsed.as_millis() / self.refill_interval.as_millis();
                let refills_u32: u32 = refills.try_into().unwrap_or(u32::MAX);
                *tokens = (*tokens + self.tokens_per_refill * refills_u32).min(self.capacity);
                *last_refill = now;
            }

            // If we have tokens, consume one and return
            if *tokens > 0 {
                *tokens -= 1;
                return;
            }

            // No tokens available, wait for next refill
            drop(tokens);
            drop(last_refill);
            tokio::time::sleep(self.refill_interval).await;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_rate_limiter() {
        let limiter = RateLimiter::new(5, 2.0);
        let start = Instant::now();

        for _ in 0..5 {
            limiter.acquire().await;
        }

        let elapsed = start.elapsed();
        assert!(elapsed < Duration::from_millis(100));

        limiter.acquire().await;
        let elapsed = start.elapsed();
        assert!(elapsed >= Duration::from_millis(100));
    }
}
