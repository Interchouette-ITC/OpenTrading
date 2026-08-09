// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Symbol search across exchanges; shared by API and MCP.

use open_trading_exchange::{
    Exchange, MarketDataClient, MarketType, descriptor_for_id, symbol_base_quote,
};
use serde::{Deserialize, Serialize};
use std::sync::Arc;

use super::MarketError;
use super::asset_display_names;
use super::asset_image_url;

/// Default max hits returned when `limit` is omitted.
pub const DEFAULT_SEARCH_LIMIT: usize = 100;
/// Hard cap for `limit` query param.
pub const MAX_SEARCH_LIMIT: usize = 500;

/// Full search flow: all exchanges + search. Single place for API and MCP.
pub async fn market_search_response(q: &str, market_type: MarketType) -> Vec<MarketSearchHit> {
    market_search_with_params(MarketSearchParams {
        q: q.to_string(),
        exchange_id: None,
        quote: None,
        limit: None,
        market_type,
    })
    .await
}

/// Search with optional exchange, quote, and limit filters.
pub async fn market_search_with_params(params: MarketSearchParams) -> Vec<MarketSearchHit> {
    let q = params.q.trim().to_uppercase();
    if q.len() < super::MIN_SEARCH_QUERY_LEN {
        return Vec::new();
    }
    let exchanges = filter_exchanges(params.exchange_id, params.market_type);
    let limit = clamp_limit(params.limit);
    let quote = normalize_quote_filter(params.quote.as_deref());
    collect_hits(&exchanges, &q, quote.as_deref(), limit, SearchMode::Search).await
}

/// Browse symbols for one exchange and/or quote; `q` is optional.
///
/// # Errors
///
/// Returns [`MarketError::BadRequest`] when neither `exchange_id` nor `quote` is set.
pub async fn market_browse_response(
    params: MarketBrowseParams,
) -> Result<Vec<MarketSearchHit>, MarketError> {
    let has_exchange = params.exchange_id.is_some();
    let has_quote = params
        .quote
        .as_ref()
        .is_some_and(|quote| !quote.trim().is_empty());
    if !has_exchange && !has_quote {
        return Err(MarketError::BadRequest(
            "exchange_id or quote is required".to_string(),
        ));
    }
    let q = params
        .q
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or("")
        .to_uppercase();
    let exchanges = filter_exchanges(params.exchange_id, params.market_type);
    let limit = clamp_limit(params.limit);
    let quote = normalize_quote_filter(params.quote.as_deref());
    Ok(collect_hits(&exchanges, &q, quote.as_deref(), limit, SearchMode::Browse).await)
}

/// One search result with parsed base/quote and optional display name.
#[derive(Debug, Clone, Serialize, Deserialize, utoipa::ToSchema)]
pub struct MarketSearchHit {
    pub symbol: String,
    pub exchange_id: u64,
    pub exchange: String,
    pub base: String,
    pub quote: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub base_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub base_image_url: Option<String>,
    pub market_type: String,
}

/// Query params for symbol search (`q` required, min length enforced).
#[derive(Debug, Clone)]
pub struct MarketSearchParams {
    pub q: String,
    pub exchange_id: Option<u64>,
    pub quote: Option<String>,
    pub limit: Option<usize>,
    pub market_type: MarketType,
}

/// Query params for symbol browse (`exchange_id` or `quote` required).
#[derive(Debug, Clone)]
pub struct MarketBrowseParams {
    pub exchange_id: Option<u64>,
    pub quote: Option<String>,
    pub q: Option<String>,
    pub limit: Option<usize>,
    pub market_type: MarketType,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum SearchMode {
    Search,
    Browse,
}

/// Returns symbols matching `q` across all given exchange clients; query shorter than `min_query_len` returns empty.
pub async fn search_symbols(
    exchanges: &[(u64, Arc<dyn MarketDataClient>)],
    q: &str,
    min_query_len: usize,
) -> Vec<MarketSearchHit> {
    let q = q.trim().to_uppercase();
    if q.len() < min_query_len {
        return Vec::new();
    }
    collect_hits(
        exchanges,
        &q,
        None,
        DEFAULT_SEARCH_LIMIT,
        SearchMode::Search,
    )
    .await
}

async fn collect_hits(
    exchanges: &[(u64, Arc<dyn MarketDataClient>)],
    q: &str,
    quote_filter: Option<&str>,
    limit: usize,
    mode: SearchMode,
) -> Vec<MarketSearchHit> {
    let mut tasks = Vec::with_capacity(exchanges.len());
    let exchange_clients: Vec<_> = exchanges
        .iter()
        .map(|(exchange_id, client)| (*exchange_id, Arc::clone(client)))
        .collect();
    for (exchange_id, client) in exchange_clients {
        let q = q.to_string();
        let quote_filter = quote_filter.map(str::to_string);
        tasks.push(tokio::spawn(async move {
            fetch_exchange_hits(exchange_id, client, &q, quote_filter.as_deref(), mode).await
        }));
    }

    let mut results = Vec::new();
    for task in tasks {
        match task.await {
            Ok(Ok(mut hits)) => results.append(&mut hits),
            Ok(Err(error)) => {
                tracing::warn!(error = %error, "fetch_usdt_symbols failed");
            }
            Err(error) => {
                tracing::warn!(error = %error, "exchange search task join failed");
            }
        }
    }

    sort_hits(&mut results, q, mode);
    if results.len() > limit {
        results.truncate(limit);
    }
    results
}

async fn fetch_exchange_hits(
    exchange_id: u64,
    client: Arc<dyn MarketDataClient>,
    q: &str,
    quote_filter: Option<&str>,
    mode: SearchMode,
) -> Result<Vec<MarketSearchHit>, open_trading_exchange::ExchangeError> {
    let symbols = client.fetch_usdt_symbols().await?;
    let exchange_label = Exchange::from_id(exchange_id).map_or_else(
        || exchange_id.to_string(),
        |exchange| exchange.label().to_string(),
    );

    let mut hits = Vec::new();
    for symbol in symbols {
        let (base, quote) =
            symbol_base_quote(&symbol).unwrap_or_else(|| (symbol.clone(), String::new()));
        if let Some(filter) = quote_filter
            && quote != filter
        {
            continue;
        }
        if mode == SearchMode::Search && !symbol_matches_query(&symbol, &base, q) {
            continue;
        }
        if mode == SearchMode::Browse
            && !q.is_empty()
            && !symbol_matches_browse_query(&symbol, &base, q)
        {
            continue;
        }
        hits.push(market_hit_from_symbol(
            symbol,
            exchange_id,
            exchange_label.clone(),
            client.default_market_type(),
        ));
    }
    Ok(hits)
}

/// Builds a search hit for one symbol on an exchange with cached display metadata.
#[must_use]
pub fn market_hit_from_symbol(
    symbol: String,
    exchange_id: u64,
    exchange: String,
    market_type: MarketType,
) -> MarketSearchHit {
    let (base, quote) =
        symbol_base_quote(&symbol).unwrap_or_else(|| (symbol.clone(), String::new()));
    let (base_name, _) = asset_display_names(&symbol);
    MarketSearchHit {
        symbol,
        exchange_id,
        exchange,
        base: base.clone(),
        quote,
        base_name: (!base_name.is_empty()).then_some(base_name),
        base_image_url: asset_image_url(&base),
        market_type: market_type.as_str().to_string(),
    }
}

/// Re-resolves `base_image_url` from the live asset-names cache.
pub fn enrich_market_hit_icons(hits: &mut [MarketSearchHit]) {
    for hit in hits.iter_mut() {
        hit.base_image_url = asset_image_url(&hit.base);
    }
}

fn symbol_matches_query(symbol: &str, base: &str, q: &str) -> bool {
    if q.is_empty() {
        return true;
    }
    let symbol = symbol.to_uppercase();
    let base = base.to_uppercase();
    symbol.contains(q) || base.contains(q)
}

fn symbol_matches_browse_query(symbol: &str, base: &str, q: &str) -> bool {
    if q.is_empty() {
        return true;
    }
    let symbol = symbol.to_uppercase();
    let base = base.to_uppercase();
    base.starts_with(q) || symbol.starts_with(q)
}

fn relevance_score(symbol: &str, base: &str, q: &str, mode: SearchMode) -> u8 {
    if mode == SearchMode::Browse && q.is_empty() {
        return 0;
    }
    let symbol = symbol.to_uppercase();
    let base = base.to_uppercase();
    if base == q || symbol == q {
        return 4;
    }
    if base.starts_with(q) {
        return 3;
    }
    if symbol.starts_with(q) {
        return 2;
    }
    if symbol.contains(q) || base.contains(q) {
        return 1;
    }
    0
}

fn sort_hits(hits: &mut [MarketSearchHit], q: &str, mode: SearchMode) {
    hits.sort_by(|left, right| {
        let left_score = relevance_score(&left.symbol, &left.base, q, mode);
        let right_score = relevance_score(&right.symbol, &right.base, q, mode);
        right_score
            .cmp(&left_score)
            .then_with(|| left.base.cmp(&right.base))
            .then_with(|| left.quote.cmp(&right.quote))
            .then_with(|| left.symbol.cmp(&right.symbol))
            .then_with(|| left.exchange_id.cmp(&right.exchange_id))
    });
}

fn filter_exchanges(
    exchange_id: Option<u64>,
    market_type: MarketType,
) -> Vec<(u64, Arc<dyn open_trading_exchange::MarketDataClient>)> {
    super::all_exchanges()
        .into_iter()
        .filter(|(id, client)| {
            if let Some(filter_id) = exchange_id
                && *id != filter_id
            {
                return false;
            }
            if client.default_market_type() != market_type {
                return false;
            }
            let Some(descriptor) = descriptor_for_id(*id) else {
                return false;
            };
            descriptor.supported_market_types.contains(&market_type)
        })
        .collect()
}

fn normalize_quote_filter(quote: Option<&str>) -> Option<String> {
    let value = quote?.trim();
    if value.is_empty() {
        None
    } else {
        Some(value.to_uppercase())
    }
}

fn clamp_limit(limit: Option<usize>) -> usize {
    limit
        .unwrap_or(DEFAULT_SEARCH_LIMIT)
        .clamp(1, MAX_SEARCH_LIMIT)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn relevance_prefers_base_prefix() {
        assert!(
            relevance_score("BTCUSDT", "BTC", "BTC", SearchMode::Search)
                > relevance_score("WBTCUSDT", "WBTC", "BTC", SearchMode::Search)
        );
    }

    #[test]
    fn symbol_matches_query_checks_base() {
        assert!(symbol_matches_query("ETHUSDT", "ETH", "ETH"));
        assert!(!symbol_matches_query("BTCUSDT", "BTC", "ETH"));
    }

    #[test]
    fn browse_query_uses_prefix_not_substring() {
        assert!(symbol_matches_browse_query("BTCUSDT", "BTC", "BTC"));
        assert!(!symbol_matches_browse_query("WBTCUSDT", "WBTC", "BTC"));
        assert!(!symbol_matches_browse_query("ETHBTC", "ETH", "BTC"));
    }

    #[test]
    fn clamp_limit_bounds() {
        assert_eq!(clamp_limit(None), DEFAULT_SEARCH_LIMIT);
        assert_eq!(clamp_limit(Some(0)), 1);
        assert_eq!(clamp_limit(Some(10_000)), MAX_SEARCH_LIMIT);
    }
}
