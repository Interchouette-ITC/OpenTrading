// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Market tools. Same behaviour as Rust/Nest `/markets/*` where applicable.

use open_trading_indicators::compute_period_returns;
use rmcp::model::{CallToolResult, ContentBlock, ErrorCode, ErrorData as McpError};
use schemars::JsonSchema;
use serde::{Deserialize, Deserializer, Serialize};
use tracing::warn;

use crate::clients::RustApiClient;
use crate::error;

/// Deserializes u64 from number, numeric string, or null (null → clear error; LLMs often send "1" or null).
pub fn exchange_id_from_value<'de, D>(d: D) -> Result<u64, D::Error>
where
    D: Deserializer<'de>,
{
    let v = Option::<serde_json::Value>::deserialize(d)?;
    let ids = shared::markets::exchange_ids_hint();
    match v {
        None => Err(serde::de::Error::custom(format!(
            "exchange_id is required, got null. Valid ids: {ids}. Call list_exchanges."
        ))),
        Some(serde_json::Value::Number(n)) => n
            .as_u64()
            .ok_or_else(|| serde::de::Error::custom("exchange_id must be a non-negative integer")),
        Some(serde_json::Value::String(s)) => {
            s.trim().parse::<u64>().map_err(serde::de::Error::custom)
        }
        Some(_) => Err(serde::de::Error::custom(format!(
            "exchange_id must be a number or numeric string. Valid ids: {ids}. Call list_exchanges."
        ))),
    }
}

/// Optional exchange id (null / missing → `None`; string or number accepted).
pub fn optional_exchange_id_from_value<'de, D>(d: D) -> Result<Option<u64>, D::Error>
where
    D: Deserializer<'de>,
{
    let v = Option::<serde_json::Value>::deserialize(d)?;
    match v {
        None | Some(serde_json::Value::Null) => Ok(None),
        Some(serde_json::Value::Number(n)) => n
            .as_u64()
            .map(Some)
            .ok_or_else(|| serde::de::Error::custom("exchange_id must be a non-negative integer")),
        Some(serde_json::Value::String(s)) => {
            let s = s.trim();
            if s.is_empty() {
                return Ok(None);
            }
            s.parse::<u64>().map(Some).map_err(serde::de::Error::custom)
        }
        Some(_) => Err(serde::de::Error::custom(
            "exchange_id must be a number, numeric string, or null",
        )),
    }
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct MarketOhlcParams {
    pub symbol: String,
    pub interval: String,
    #[serde(deserialize_with = "exchange_id_from_value")]
    pub exchange_id: u64,
    #[serde(default)]
    pub limit: Option<u16>,
    pub market_type: String,
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct MarketBySymbolParams {
    pub symbol: String,
    #[serde(deserialize_with = "exchange_id_from_value")]
    pub exchange_id: u64,
    pub market_type: String,
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct MarketOrderbookParams {
    pub symbol: String,
    #[serde(deserialize_with = "exchange_id_from_value")]
    pub exchange_id: u64,
    pub market_type: String,
    #[serde(default)]
    pub depth: Option<u16>,
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct MarketTradesParams {
    pub symbol: String,
    #[serde(deserialize_with = "exchange_id_from_value")]
    pub exchange_id: u64,
    pub market_type: String,
    #[serde(default)]
    pub limit: Option<u16>,
}

/// Params for `feed_snapshot`: ticker from WebSocket feed when available.
#[derive(Serialize, Deserialize, JsonSchema)]
pub struct FeedSnapshotParams {
    pub symbol: String,
    #[serde(deserialize_with = "exchange_id_from_value")]
    pub exchange_id: u64,
    pub market_type: String,
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct MarketSearchParams {
    /// Search query (e.g. BTC). Min length 3.
    pub q: String,
    pub market_type: String,
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct MarketPopularParams {
    #[serde(default, deserialize_with = "optional_exchange_id_from_value")]
    #[schemars(description = "Optional exchange id; omit to rank across major spot venues")]
    pub exchange_id: Option<u64>,
    #[serde(default)]
    #[schemars(description = "Quote currency (default USDT)")]
    pub quote: Option<String>,
    #[serde(default)]
    #[schemars(description = "Max results (default 12, max 24)")]
    pub limit: Option<u16>,
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct MarketBrowseParams {
    #[serde(default, deserialize_with = "optional_exchange_id_from_value")]
    pub exchange_id: Option<u64>,
    #[serde(default)]
    pub quote: Option<String>,
    #[serde(default)]
    pub q: Option<String>,
    #[serde(default)]
    pub limit: Option<u16>,
    pub market_type: String,
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct MarketPerformanceParams {
    pub symbol: String,
    #[serde(deserialize_with = "exchange_id_from_value")]
    pub exchange_id: u64,
    #[serde(default)]
    pub market_type: Option<String>,
}

/// Empty params for `list_exchanges` tool.
#[derive(Serialize, Deserialize, JsonSchema)]
pub struct ListExchangesParams {}

fn json_text_result(value: &serde_json::Value) -> Result<CallToolResult, McpError> {
    Ok(CallToolResult::success(vec![ContentBlock::text(
        serde_json::to_string(value)
            .map_err(|e| McpError::new(ErrorCode(-32603), e.to_string(), None))?,
    )]))
}

pub async fn market_ohlc(params: MarketOhlcParams) -> Result<CallToolResult, McpError> {
    let exchange_id = params.exchange_id;
    let out = shared::markets::market_ohlc_response(
        exchange_id,
        params.symbol.trim(),
        Some(params.interval.as_str()),
        params.limit,
        Some(params.market_type.as_str()),
    )
    .await
    .map_err(|e| {
        warn!(
            symbol = %params.symbol.trim(),
            exchange_id = exchange_id,
            error = %e,
            "market_ohlc failed"
        );
        error::market_error_to_mcp(&e, exchange_id)
    })?;
    Ok(CallToolResult::success(vec![ContentBlock::text(
        serde_json::to_string(&out)
            .map_err(|e| McpError::new(ErrorCode(-32603), e.to_string(), None))?,
    )]))
}

/// Ticker for symbol (same as API GET /markets/{symbol}).
pub async fn market_by_symbol(params: MarketBySymbolParams) -> Result<CallToolResult, McpError> {
    let exchange_id = params.exchange_id;
    let symbol = params.symbol.trim();
    let out = shared::markets::market_by_symbol_response(
        exchange_id,
        symbol,
        Some(params.market_type.as_str()),
    )
    .await
    .map_err(|e| {
        warn!(
            symbol = %symbol,
            exchange_id = exchange_id,
            error = %e,
            "market_by_symbol failed: symbol not listed or exchange error"
        );
        error::market_error_to_mcp(&e, exchange_id)
    })?;
    Ok(CallToolResult::success(vec![ContentBlock::text(
        out.to_string(),
    )]))
}

/// Feed snapshot via Rust API live feed (`OT_RUST_URL` `/markets/{symbol}/feed-snapshot`).
pub async fn feed_snapshot(
    params: FeedSnapshotParams,
    rust_api: &RustApiClient,
) -> Result<CallToolResult, McpError> {
    let exchange_id = params.exchange_id;
    shared::markets::resolve_market_type_or_exchange_default(
        exchange_id,
        Some(params.market_type.as_str()),
    )
    .map_err(|e| error::market_error_to_mcp(&e, exchange_id))?;
    let symbol = params.symbol.trim();
    let path = format!("/markets/{symbol}/feed-snapshot");
    let value = rust_api
        .get_json_query(
            &path,
            &[
                ("exchange_id", exchange_id.to_string()),
                ("market_type", params.market_type.clone()),
            ],
        )
        .await?;
    json_text_result(&value)
}

pub async fn market_search(params: MarketSearchParams) -> Result<CallToolResult, McpError> {
    let q = params.q.trim();
    let market_type = shared::markets::require_market_type(Some(params.market_type.as_str()))
        .map_err(|e| error::market_error_to_mcp(&e, 0))?;
    let results = shared::markets::market_search_response(q, market_type).await;
    Ok(CallToolResult::success(vec![ContentBlock::text(
        serde_json::to_string(&results)
            .map_err(|e| McpError::new(ErrorCode(-32603), e.to_string(), None))?,
    )]))
}

/// No params; returns list of supported exchanges (`exchange_id`, exchange).
pub fn list_exchanges() -> Result<CallToolResult, McpError> {
    let list = shared::markets::list_exchanges();
    Ok(CallToolResult::success(vec![ContentBlock::text(
        serde_json::to_string(&list)
            .map_err(|e| McpError::new(ErrorCode(-32603), e.to_string(), None))?,
    )]))
}

/// Live order book via Rust API (`OT_RUST_URL` `/markets/{symbol}/orderbook`).
pub async fn market_orderbook(
    params: MarketOrderbookParams,
    rust_api: &RustApiClient,
) -> Result<CallToolResult, McpError> {
    let exchange_id = params.exchange_id;
    shared::markets::resolve_market_type_or_exchange_default(
        exchange_id,
        Some(params.market_type.as_str()),
    )
    .map_err(|e| error::market_error_to_mcp(&e, exchange_id))?;
    let symbol = params.symbol.trim();
    let path = format!("/markets/{symbol}/orderbook");
    let mut query = vec![
        ("exchange_id", exchange_id.to_string()),
        ("market_type", params.market_type.clone()),
    ];
    if let Some(depth) = params.depth {
        query.push(("depth", depth.to_string()));
    }
    let value = rust_api.get_json_query(&path, &query).await?;
    json_text_result(&value)
}

pub async fn market_trades(params: MarketTradesParams) -> Result<CallToolResult, McpError> {
    let exchange_id = params.exchange_id;
    let out = shared::markets::market_trades_response(shared::markets::MarketTradesParams {
        exchange_id,
        symbol: params.symbol.trim().to_string(),
        market_type: Some(params.market_type.clone()),
        limit: params.limit,
    })
    .await
    .map_err(|e| error::market_error_to_mcp(&e, exchange_id))?;
    Ok(CallToolResult::success(vec![ContentBlock::text(
        out.to_string(),
    )]))
}

/// Popular markets by volume (same as API `/markets/popular`).
pub async fn market_popular(params: MarketPopularParams) -> Result<CallToolResult, McpError> {
    let results = shared::markets::market_popular_response(shared::markets::MarketPopularParams {
        exchange_id: params.exchange_id,
        quote: params.quote,
        limit: params.limit.map(usize::from),
    })
    .await
    .map_err(|e| error::market_error_to_mcp(&e, params.exchange_id.unwrap_or(0)))?;
    Ok(CallToolResult::success(vec![ContentBlock::text(
        serde_json::to_string(&results)
            .map_err(|e| McpError::new(ErrorCode(-32603), e.to_string(), None))?,
    )]))
}

/// Browse symbols (same as API `/markets/browse`).
pub async fn market_browse(params: MarketBrowseParams) -> Result<CallToolResult, McpError> {
    let market_type = shared::markets::require_market_type(Some(params.market_type.as_str()))
        .map_err(|e| error::market_error_to_mcp(&e, params.exchange_id.unwrap_or(0)))?;
    let results = shared::markets::market_browse_response(shared::markets::MarketBrowseParams {
        exchange_id: params.exchange_id,
        quote: params.quote,
        q: params.q,
        limit: params.limit.map(usize::from),
        market_type,
    })
    .await
    .map_err(|e| error::market_error_to_mcp(&e, params.exchange_id.unwrap_or(0)))?;
    Ok(CallToolResult::success(vec![ContentBlock::text(
        serde_json::to_string(&results)
            .map_err(|e| McpError::new(ErrorCode(-32603), e.to_string(), None))?,
    )]))
}

/// Period performance 1D…1Y (same as API `/markets/{symbol}/performance`).
pub async fn market_performance(
    params: MarketPerformanceParams,
) -> Result<CallToolResult, McpError> {
    let exchange_id = params.exchange_id;
    let symbol = params.symbol.trim();
    let values = shared::markets::market_ohlc_response(
        exchange_id,
        symbol,
        Some("1d"),
        Some(shared::markets::OHLC_1D_LIMIT_FOR_PERFORMANCE),
        params.market_type.as_deref(),
    )
    .await
    .map_err(|e| error::market_error_to_mcp(&e, exchange_id))?;
    let closes: Vec<f64> = values
        .iter()
        .filter_map(|v| v.get("close").and_then(serde_json::Value::as_f64))
        .collect();
    let perf = compute_period_returns(&closes);
    let mut out = serde_json::Map::new();
    if let Some(v) = perf.one_d {
        out.insert("1D".to_string(), serde_json::json!(v));
    }
    if let Some(v) = perf.one_w {
        out.insert("1W".to_string(), serde_json::json!(v));
    }
    if let Some(v) = perf.one_m {
        out.insert("1M".to_string(), serde_json::json!(v));
    }
    if let Some(v) = perf.three_m {
        out.insert("3M".to_string(), serde_json::json!(v));
    }
    if let Some(v) = perf.six_m {
        out.insert("6M".to_string(), serde_json::json!(v));
    }
    if let Some(v) = perf.one_y {
        out.insert("1Y".to_string(), serde_json::json!(v));
    }
    json_text_result(&serde_json::Value::Object(out))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn optional_exchange_id_accepts_string() {
        let v: MarketPopularParams =
            serde_json::from_str(r#"{"exchange_id":"1","quote":"USDT"}"#).expect("parse");
        assert_eq!(v.exchange_id, Some(1));
    }

    #[test]
    fn optional_exchange_id_null_is_none() {
        let v: MarketPopularParams =
            serde_json::from_str(r#"{"exchange_id":null}"#).expect("parse");
        assert_eq!(v.exchange_id, None);
    }
}
