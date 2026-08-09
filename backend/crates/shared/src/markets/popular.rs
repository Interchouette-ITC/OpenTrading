// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Top spot bases by 24h quote volume across major CEXes; each row uses the venue with the highest turnover for that base.

use std::collections::HashMap;
use std::sync::{Arc, OnceLock};
use std::time::{Duration, Instant};

use open_trading_exchange::{Exchange, QuoteCurrency, descriptor_for_id, symbol_base_quote};
use tokio::sync::RwLock;

use super::MarketError;
use super::MarketSearchHit;
use super::exchange::exchange_client;
use super::search::{enrich_market_hit_icons, market_hit_from_symbol};

/// Cache key sentinel when ranking volume across major spot CEXes (bump to invalidate in-memory cache).
const POPULAR_ALL_EXCHANGES_ID: u64 = 2;
/// Exchanges scanned for quote volume (bulk ticker APIs only). Bitget excluded: tokenized-equity pairs report fake multi-billion USDT turnover.
const POPULAR_VOLUME_EXCHANGE_IDS: &[u64] = &[
    Exchange::Binance as u64,
    Exchange::Kucoin as u64,
    Exchange::Okx as u64,
    Exchange::Bybit as u64,
];
const DEFAULT_POPULAR_QUOTE: QuoteCurrency = QuoteCurrency::SPOT_DEFAULT;
pub const DEFAULT_POPULAR_LIMIT: usize = 12;
pub const MAX_POPULAR_LIMIT: usize = 32;
const POPULAR_CACHE_TTL: Duration = Duration::from_secs(300);
/// Drops pairs with implausible 24h quote turnover (wash / synthetic feeds).
const POPULAR_MAX_QUOTE_VOLUME_USD: f64 = 2_000_000_000.0;

/// Params for top-volume market list.
#[derive(Debug, Clone)]
pub struct MarketPopularParams {
    pub quote: Option<String>,
    pub limit: Option<usize>,
    pub exchange_id: Option<u64>,
}

#[derive(Clone, Hash, Eq, PartialEq)]
struct PopularCacheKey {
    exchange_id: u64,
    quote: String,
    limit: usize,
}

struct CachedPopular {
    hits: Vec<MarketSearchHit>,
    fetched_at: Instant,
}

struct PopularMarketsCache {
    inner: RwLock<HashMap<PopularCacheKey, CachedPopular>>,
}

impl PopularMarketsCache {
    fn new() -> Self {
        Self {
            inner: RwLock::new(HashMap::new()),
        }
    }

    async fn get(&self, key: &PopularCacheKey, max_age: Duration) -> Option<Vec<MarketSearchHit>> {
        let guard = self.inner.read().await;
        let entry = guard.get(key)?;
        let stale = entry.fetched_at.elapsed() > max_age;
        let hits = entry.hits.clone();
        drop(guard);
        if stale {
            return None;
        }
        Some(fresh_icon_hits(hits))
    }

    async fn get_stale(&self, key: &PopularCacheKey) -> Option<Vec<MarketSearchHit>> {
        let guard = self.inner.read().await;
        let hits = guard.get(key).map(|entry| entry.hits.clone());
        drop(guard);
        hits.map(fresh_icon_hits)
    }

    async fn set(&self, key: PopularCacheKey, hits: Vec<MarketSearchHit>) {
        let mut guard = self.inner.write().await;
        guard.insert(
            key,
            CachedPopular {
                hits,
                fetched_at: Instant::now(),
            },
        );
    }
}

fn popular_cache() -> Arc<PopularMarketsCache> {
    static CACHE: OnceLock<Arc<PopularMarketsCache>> = OnceLock::new();
    Arc::clone(CACHE.get_or_init(|| Arc::new(PopularMarketsCache::new())))
}

fn cache_key_from_params(params: &MarketPopularParams) -> PopularCacheKey {
    let exchange_id = params.exchange_id.unwrap_or(POPULAR_ALL_EXCHANGES_ID);
    let quote = params
        .quote
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or(DEFAULT_POPULAR_QUOTE.as_str())
        .to_uppercase();
    let limit = params
        .limit
        .unwrap_or(DEFAULT_POPULAR_LIMIT)
        .clamp(1, MAX_POPULAR_LIMIT);
    PopularCacheKey {
        exchange_id,
        quote,
        limit,
    }
}

fn fresh_icon_hits(mut hits: Vec<MarketSearchHit>) -> Vec<MarketSearchHit> {
    enrich_market_hit_icons(&mut hits);
    hits
}

/// Prefetches default popular lists in the background (call once at API startup).
pub fn warm_popular_markets_cache() {
    let cache = popular_cache();
    tokio::spawn(async move {
        let mut total_hits = 0usize;
        let mut total_icons = 0usize;
        for quote in QuoteCurrency::POPULAR_WARMUP {
            let params = MarketPopularParams {
                quote: Some(quote.as_str().to_string()),
                limit: Some(DEFAULT_POPULAR_LIMIT),
                exchange_id: None,
            };
            match fetch_popular_uncached(&params).await {
                Ok(hits) => {
                    total_hits += hits.len();
                    total_icons += hits
                        .iter()
                        .filter(|hit| hit.base_image_url.is_some())
                        .count();
                    cache.set(cache_key_from_params(&params), hits).await;
                }
                Err(error) => {
                    tracing::warn!(quote = %quote, error = %error, "popular cache warmup failed");
                }
            }
        }
        tracing::info!(
            hits = total_hits,
            icons = total_icons,
            "Popular markets cache warmed"
        );
    });
}

/// Returns top spot bases by 24h quote volume. Without `exchange_id`, ranks across major CEXes; each base keeps the venue with the highest quote turnover.
///
/// # Errors
///
/// Returns [`MarketError::BadRequest`] for unknown `exchange_id`, or [`MarketError::Exchange`] on upstream failure.
pub async fn market_popular_response(
    params: MarketPopularParams,
) -> Result<Vec<MarketSearchHit>, MarketError> {
    let cache = popular_cache();
    let key = cache_key_from_params(&params);

    if let Some(hits) = cache.get(&key, POPULAR_CACHE_TTL).await {
        return Ok(hits);
    }

    if let Some(stale) = cache.get_stale(&key).await {
        let refresh_params = params.clone();
        let refresh_key = key.clone();
        let refresh_cache = Arc::clone(&cache);
        tokio::spawn(async move {
            match fetch_popular_uncached(&refresh_params).await {
                Ok(fresh) => {
                    refresh_cache.set(refresh_key, fresh).await;
                }
                Err(error) => {
                    tracing::warn!(error = %error, "popular cache refresh failed");
                }
            }
        });
        return Ok(stale);
    }

    let hits = fetch_popular_uncached(&params).await?;
    cache.set(key, hits.clone()).await;
    Ok(fresh_icon_hits(hits))
}

async fn fetch_popular_uncached(
    params: &MarketPopularParams,
) -> Result<Vec<MarketSearchHit>, MarketError> {
    let quote = params
        .quote
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or(DEFAULT_POPULAR_QUOTE.as_str())
        .to_uppercase();
    let limit = params
        .limit
        .unwrap_or(DEFAULT_POPULAR_LIMIT)
        .clamp(1, MAX_POPULAR_LIMIT);

    let hits = if let Some(exchange_id) = params.exchange_id {
        ranked_hits_for_exchange(exchange_id, &quote, limit).await?
    } else {
        ranked_hits_across_spot_exchanges(&quote, limit).await?
    };
    Ok(fresh_icon_hits(hits))
}

async fn ranked_hits_across_spot_exchanges(
    quote: &str,
    limit: usize,
) -> Result<Vec<MarketSearchHit>, MarketError> {
    let mut best_by_base: HashMap<String, (f64, MarketSearchHit)> = HashMap::new();

    for exchange_id in spot_exchanges_for_popular_ranking() {
        match ranked_pairs_for_exchange(exchange_id, quote).await {
            Ok(ranked) => {
                for (volume, hit) in ranked {
                    match best_by_base.get(&hit.base) {
                        Some((best_volume, _)) if *best_volume >= volume => {}
                        _ => {
                            best_by_base.insert(hit.base.clone(), (volume, hit));
                        }
                    }
                }
            }
            Err(error) => {
                tracing::debug!(
                    exchange_id,
                    error = %error,
                    "popular volume skip exchange"
                );
            }
        }
    }

    if best_by_base.is_empty() {
        return Ok(Vec::new());
    }

    let mut merged: Vec<(f64, MarketSearchHit)> = best_by_base.into_values().collect();
    merged.sort_by(|left, right| {
        right
            .0
            .partial_cmp(&left.0)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    Ok(merged.into_iter().take(limit).map(|(_, hit)| hit).collect())
}

fn spot_exchanges_for_popular_ranking() -> Vec<u64> {
    POPULAR_VOLUME_EXCHANGE_IDS
        .iter()
        .copied()
        .filter(|exchange_id| {
            descriptor_for_id(*exchange_id)
                .is_some_and(|descriptor| descriptor.capabilities.bulk_ticker_24h)
        })
        .collect()
}

async fn ranked_hits_for_exchange(
    exchange_id: u64,
    quote: &str,
    limit: usize,
) -> Result<Vec<MarketSearchHit>, MarketError> {
    let ranked = ranked_pairs_for_exchange(exchange_id, quote).await?;
    let mut seen_bases = std::collections::HashSet::new();
    let mut results = Vec::with_capacity(limit);
    for (_, hit) in ranked {
        if seen_bases.insert(hit.base.clone()) {
            results.push(hit);
            if results.len() >= limit {
                break;
            }
        }
    }
    Ok(results)
}

async fn ranked_pairs_for_exchange(
    exchange_id: u64,
    quote: &str,
) -> Result<Vec<(f64, MarketSearchHit)>, MarketError> {
    let client = exchange_client(exchange_id)?;
    let tickers = client
        .fetch_ticker_24h_all()
        .await
        .map_err(MarketError::Exchange)?;
    let exchange_label = Exchange::from_id(exchange_id).map_or_else(
        || exchange_id.to_string(),
        |exchange| exchange.label().to_string(),
    );

    let mut ranked: Vec<(f64, MarketSearchHit)> = tickers
        .into_iter()
        .filter_map(|ticker| {
            let (base, pair_quote) = symbol_base_quote(&ticker.symbol)?;
            if pair_quote != quote {
                return None;
            }
            let rank_volume = ticker.quote_volume_for_ranking();
            if !is_popular_volume_candidate(exchange_id, &base, rank_volume) {
                return None;
            }
            let hit = market_hit_from_symbol(
                ticker.symbol,
                exchange_id,
                exchange_label.clone(),
                client.default_market_type(),
            );
            Some((rank_volume, hit))
        })
        .collect();

    ranked.sort_by(|left, right| {
        right
            .0
            .partial_cmp(&left.0)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    Ok(ranked)
}

fn is_popular_volume_candidate(exchange_id: u64, base: &str, quote_volume: f64) -> bool {
    if !quote_volume.is_finite() || quote_volume <= 0.0 {
        return false;
    }
    if quote_volume > POPULAR_MAX_QUOTE_VOLUME_USD {
        return false;
    }
    let base = base.trim().to_uppercase();
    if matches!(
        base.as_str(),
        "USDT"
            | "USDC"
            | "USD1"
            | "USDE"
            | "FDUSD"
            | "BUSD"
            | "DAI"
            | "TUSD"
            | "RLUSD"
            | "USDP"
            | "EUR"
            | "GBP"
            | "USD"
    ) {
        return false;
    }
    if exchange_id == Exchange::Bitget as u64 && is_bitget_tokenized_equity_base(&base) {
        return false;
    }
    true
}

/// Bitget synthetic US equities use an `R` prefix (e.g. `RSPY`, `RIWM`) with inflated quote volume.
fn is_bitget_tokenized_equity_base(base: &str) -> bool {
    let bytes = base.as_bytes();
    bytes.len() >= 4 && bytes[0] == b'R' && bytes[1..].iter().all(u8::is_ascii_uppercase)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_popular_limit_is_bounded() {
        let limit = MarketPopularParams {
            quote: None,
            limit: Some(100),
            exchange_id: None,
        }
        .limit
        .unwrap_or(DEFAULT_POPULAR_LIMIT)
        .clamp(1, MAX_POPULAR_LIMIT);
        assert_eq!(limit, MAX_POPULAR_LIMIT);
    }

    #[test]
    fn cache_key_uses_all_exchanges_when_exchange_id_omitted() {
        let key = cache_key_from_params(&MarketPopularParams {
            quote: Some("usdt".to_string()),
            limit: Some(8),
            exchange_id: None,
        });
        assert_eq!(key.exchange_id, POPULAR_ALL_EXCHANGES_ID);
        assert_eq!(key.quote, QuoteCurrency::Usdt.as_str());
        assert_eq!(key.limit, 8);
    }

    #[test]
    fn cache_key_normalizes_quote_and_limit() {
        let key = cache_key_from_params(&MarketPopularParams {
            quote: Some(" usdt ".to_string()),
            limit: Some(8),
            exchange_id: Some(1),
        });
        assert_eq!(key.quote, QuoteCurrency::Usdt.as_str());
        assert_eq!(key.limit, 8);
        assert_eq!(key.exchange_id, 1);
    }

    #[test]
    fn spot_exchanges_for_popular_ranking_includes_major_cex_bulk_feeds() {
        let ids = spot_exchanges_for_popular_ranking();
        assert!(ids.contains(&(Exchange::Binance as u64)));
        assert!(ids.contains(&(Exchange::Okx as u64)));
        assert!(!ids.contains(&(Exchange::Kraken as u64)));
    }

    #[test]
    fn popular_candidate_rejects_tokenized_equity_volume_spike() {
        let bitget = Exchange::Bitget as u64;
        let binance = Exchange::Binance as u64;
        assert!(!is_popular_volume_candidate(
            bitget,
            "RSPY",
            4_500_000_000.0
        ));
        assert!(!is_popular_volume_candidate(
            bitget,
            "RIWM",
            4_699_000_000.0
        ));
        assert!(is_popular_volume_candidate(binance, "BTC", 747_000_000.0));
        assert!(!is_popular_volume_candidate(
            binance,
            "USDC",
            1_300_000_000.0
        ));
        assert!(!is_popular_volume_candidate(
            binance,
            "ETH",
            3_000_000_000.0
        ));
    }

    #[test]
    fn spot_exchanges_for_popular_ranking_excludes_bitget() {
        let ids = spot_exchanges_for_popular_ranking();
        assert!(!ids.contains(&(Exchange::Bitget as u64)));
    }
}
