// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Simple in-memory cache with TTL.

use std::collections::HashMap;
use std::hash::Hash;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::RwLock;

struct CacheEntry<T> {
    value: T,
    expires_at: Instant,
}

/// Simple in-memory cache with TTL.
pub struct Cache<K, V> {
    data: Arc<RwLock<HashMap<K, CacheEntry<V>>>>,
    default_ttl: Duration,
}

impl<K, V> Cache<K, V>
where
    K: Hash + Eq + Clone + Send + Sync + 'static,
    V: Clone + Send + Sync + 'static,
{
    /// Create a new cache with default TTL.
    #[must_use]
    pub fn new(default_ttl: Duration) -> Self {
        Self {
            data: Arc::new(RwLock::new(HashMap::new())),
            default_ttl,
        }
    }

    /// Get a value from cache if it exists and hasn't expired.
    pub async fn get(&self, key: &K) -> Option<V> {
        let data = self.data.read().await;
        if let Some(entry) = data.get(key)
            && entry.expires_at > Instant::now()
        {
            let value = entry.value.clone();
            drop(data);
            return Some(value);
        }
        drop(data);
        None
    }

    /// Insert a value into cache with default TTL.
    pub async fn set(&self, key: K, value: V) {
        self.set_with_ttl(key, value, self.default_ttl).await;
    }

    /// Insert a value into cache with custom TTL.
    pub async fn set_with_ttl(&self, key: K, value: V, ttl: Duration) {
        let mut data = self.data.write().await;
        data.insert(
            key,
            CacheEntry {
                value,
                expires_at: Instant::now() + ttl,
            },
        );
    }

    /// Remove expired entries (cleanup).
    pub async fn cleanup(&self) {
        let now = Instant::now();
        let mut data = self.data.write().await;
        data.retain(|_, entry| entry.expires_at > now);
    }

    /// Clear all entries.
    pub async fn clear(&self) {
        let mut data = self.data.write().await;
        data.clear();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const TEST_CACHE_TTL_MS: u64 = 100;
    const TEST_CACHE_EXPIRY_SLEEP_MS: u64 = 150;

    #[tokio::test]
    async fn test_cache_get_set() {
        let cache = Cache::new(Duration::from_mins(1));
        cache.set("key1".to_string(), "value1".to_string()).await;

        assert_eq!(
            cache.get(&"key1".to_string()).await,
            Some("value1".to_string())
        );
        assert_eq!(cache.get(&"key2".to_string()).await, None);
    }

    #[tokio::test]
    async fn test_cache_expiry() {
        let cache = Cache::new(Duration::from_millis(TEST_CACHE_TTL_MS));
        cache.set("key1".to_string(), "value1".to_string()).await;

        assert_eq!(
            cache.get(&"key1".to_string()).await,
            Some("value1".to_string())
        );

        tokio::time::sleep(Duration::from_millis(TEST_CACHE_EXPIRY_SLEEP_MS)).await;
        assert_eq!(cache.get(&"key1".to_string()).await, None);
    }
}
