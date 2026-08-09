// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Shared ticker response shape for API and MCP.

use open_trading_exchange::{
    InstrumentKey, MarketDataClient, MarketType, PerpetualMarketInfo, Ticker24h, TickerState,
};
use serde_json::Value as JsonValue;

use super::MarketError;
use super::instrument::{resolve_market_type, resolve_market_type_or_exchange_default};

/// Adds display fields to a ticker JSON object (`base_asset_name`, `quote_asset_name`, `price_at_utc_midnight`).
///
/// API calls this when asset names and midnight price are available; MCP omits it.
pub fn add_ticker_display_fields(
    obj: &mut serde_json::Map<String, JsonValue>,
    base_asset_name: &str,
    quote_asset_name: &str,
    price_at_utc_midnight: f64,
) {
    obj.insert(
        "price_at_utc_midnight".to_string(),
        JsonValue::from(price_at_utc_midnight),
    );
    obj.insert(
        "base_asset_name".to_string(),
        JsonValue::from(base_asset_name),
    );
    obj.insert(
        "quote_asset_name".to_string(),
        JsonValue::from(quote_asset_name),
    );
}

/// Builds the common ticker JSON object for API/MCP responses.
#[must_use]
pub fn ticker_to_json_value(ticker: &Ticker24h, exchange_id: u64) -> JsonValue {
    ticker_response_json(
        ticker,
        exchange_id,
        MarketType::Spot,
        "",
        "",
        ticker.price_at_utc_midnight.unwrap_or(0.0),
        None,
    )
}

/// Full ticker response with display fields. Single place for API and MCP; same output shape.
#[must_use]
pub fn ticker_response_json(
    ticker: &Ticker24h,
    exchange_id: u64,
    market_type: MarketType,
    base_asset_name: &str,
    quote_asset_name: &str,
    price_at_utc_midnight: f64,
    perpetual: Option<&PerpetualMarketInfo>,
) -> JsonValue {
    let extended = ticker
        .extended
        .as_ref()
        .and_then(|e| serde_json::to_value(e).ok());
    let perpetual_value = perpetual.and_then(|info| serde_json::to_value(info).ok());
    let mut out = serde_json::json!({
        "symbol": ticker.symbol,
        "exchange_id": exchange_id,
        "market_type": market_type.as_str(),
        "last_price": ticker.last_price,
        "last_price_display": ticker.last_price_display,
        "volume": ticker.volume,
        "extended": extended,
        "perpetual": perpetual_value
    });
    if let Some(obj) = out.as_object_mut() {
        if let Some(bid) = ticker.bid_price {
            obj.insert("bid_price".to_string(), JsonValue::from(bid));
        }
        if let Some(ask) = ticker.ask_price {
            obj.insert("ask_price".to_string(), JsonValue::from(ask));
        }
        add_ticker_display_fields(
            obj,
            base_asset_name,
            quote_asset_name,
            price_at_utc_midnight,
        );
    }
    out
}

/// WebSocket feed snapshot for `(symbol, exchange_id, market_type)`.
///
/// # Errors
///
/// Returns [`MarketError::BadRequest`] when `exchange_id` is unknown or `market_type` is invalid.
pub async fn feed_snapshot_json(
    ticker_state: &TickerState,
    symbol: &str,
    exchange_id: u64,
    market_type: Option<&str>,
) -> Result<JsonValue, MarketError> {
    let market_type = resolve_market_type_or_exchange_default(exchange_id, market_type)?;
    Ok(
        match ticker_state
            .get_with_market_type_fallback(symbol, exchange_id, market_type)
            .await
        {
            Some((resolved_type, ticker)) => {
                let (base, quote) = super::asset_display_names(symbol);
                ticker_response_json(
                    &ticker,
                    exchange_id,
                    resolved_type,
                    &base,
                    &quote,
                    ticker.price_at_utc_midnight.unwrap_or(0.0),
                    None,
                )
            }
            None => JsonValue::Null,
        },
    )
}

/// Full by-symbol flow: fetches ticker from exchange REST.
///
/// # Errors
///
/// Returns `MarketError` when `exchange_id` is unknown or the exchange call fails.
pub async fn market_by_symbol_response(
    exchange_id: u64,
    symbol: &str,
    market_type: Option<&str>,
) -> Result<JsonValue, MarketError> {
    market_by_symbol_response_with_state(exchange_id, symbol, market_type, None).await
}

/// Full by-symbol flow with optional ticker state for open-interest delta tracking.
///
/// # Errors
///
/// Returns `MarketError` when `exchange_id` is unknown or the exchange call fails.
pub async fn market_by_symbol_response_with_state(
    exchange_id: u64,
    symbol: &str,
    market_type: Option<&str>,
    ticker_state: Option<&TickerState>,
) -> Result<JsonValue, MarketError> {
    let market_type = resolve_market_type(exchange_id, market_type)?;
    let (base, quote) = super::asset_display_names(symbol);
    let client = super::exchange_client(exchange_id)?;
    market_by_symbol_json(
        client.as_ref(),
        symbol,
        exchange_id,
        market_type,
        &base,
        &quote,
        ticker_state,
    )
    .await
}

/// Fetches ticker via client and returns full JSON. Same path for API and MCP.
///
/// # Errors
///
/// Returns `MarketError::Exchange` when the exchange call fails.
pub async fn market_by_symbol_json(
    client: &dyn MarketDataClient,
    symbol: &str,
    exchange_id: u64,
    market_type: MarketType,
    base_asset_name: &str,
    quote_asset_name: &str,
    ticker_state: Option<&TickerState>,
) -> Result<JsonValue, MarketError> {
    let ticker = client
        .ticker_for_symbol(symbol.trim())
        .await
        .map_err(MarketError::Exchange)?;
    let mut perpetual = client
        .fetch_perpetual_info(symbol.trim())
        .await
        .map_err(MarketError::Exchange)?;
    if let Some(info) = perpetual.as_mut() {
        info.compute_basis();
        apply_open_interest_delta(ticker_state, symbol, exchange_id, market_type, info).await;
    }
    Ok(ticker_response_json(
        &ticker,
        exchange_id,
        market_type,
        base_asset_name,
        quote_asset_name,
        ticker.price_at_utc_midnight.unwrap_or(0.0),
        perpetual.as_ref(),
    ))
}

async fn apply_open_interest_delta(
    ticker_state: Option<&TickerState>,
    symbol: &str,
    exchange_id: u64,
    market_type: MarketType,
    info: &mut PerpetualMarketInfo,
) {
    let Some(open_interest) = info.open_interest.filter(|value| value.is_finite()) else {
        return;
    };
    let Some(state) = ticker_state else {
        return;
    };
    let key = InstrumentKey {
        symbol: symbol.trim().to_lowercase(),
        exchange_id,
        market_type,
    };
    if let Some(delta) = state.record_open_interest_for(key, open_interest).await {
        info.open_interest_delta = Some(delta);
    }
}

#[cfg(test)]
mod tests {
    use super::feed_snapshot_json;
    use open_trading_exchange::{InstrumentKey, MarketType, Ticker24h, TickerState};
    use serde_json::Value as JsonValue;

    fn sample_ticker(symbol: &str, last_price: f64) -> Ticker24h {
        Ticker24h {
            symbol: symbol.to_string(),
            last_price,
            last_price_display: None,
            volume: 0.0,
            price_at_utc_midnight: None,
            bid_price: Some(last_price - 1.0),
            ask_price: Some(last_price + 1.0),
            extended: None,
        }
    }

    #[tokio::test]
    async fn feed_snapshot_json_reads_perpetual_feed_entry() {
        let state = TickerState::new();
        state
            .set_for(
                InstrumentKey {
                    symbol: "btcusd".to_string(),
                    exchange_id: 10,
                    market_type: MarketType::Perpetual,
                },
                sample_ticker("BTCUSD", 67_500.0),
            )
            .await;

        let json = feed_snapshot_json(&state, "BTCUSD", 10, Some("perpetual"))
            .await
            .expect("snapshot");
        assert_ne!(json, JsonValue::Null);
        assert_eq!(
            json.get("market_type").and_then(JsonValue::as_str),
            Some("perpetual")
        );
        assert_eq!(
            json.get("last_price").and_then(JsonValue::as_f64),
            Some(67_500.0)
        );
    }

    #[tokio::test]
    async fn feed_snapshot_json_null_when_no_feed_entry() {
        let state = TickerState::new();
        let json = feed_snapshot_json(&state, "BTCUSD", 10, Some("perpetual"))
            .await
            .expect("snapshot");
        assert_eq!(json, JsonValue::Null);
    }
}
