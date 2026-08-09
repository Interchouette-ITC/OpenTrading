// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Recent public trades for API and MCP.

use open_trading_exchange::{MarketType, Trade};
use serde_json::Value as JsonValue;

use super::MarketError;
use super::instrument::resolve_market_type;

const DEFAULT_TRADES_LIMIT: u16 = 100;
const MAX_TRADES_LIMIT: u16 = 500;

/// Query options for recent trades fetch.
#[derive(Debug, Clone)]
pub struct MarketTradesParams {
    pub exchange_id: u64,
    pub symbol: String,
    pub market_type: Option<String>,
    pub limit: Option<u16>,
}

fn clamp_limit(limit: Option<u16>) -> u16 {
    limit
        .unwrap_or(DEFAULT_TRADES_LIMIT)
        .clamp(1, MAX_TRADES_LIMIT)
}

/// Fetches recent trades JSON for one instrument.
///
/// # Errors
///
/// Returns [`MarketError`] when the exchange or market type is invalid or upstream fails.
pub async fn market_trades_response(params: MarketTradesParams) -> Result<JsonValue, MarketError> {
    let market_type = resolve_market_type(params.exchange_id, params.market_type.as_deref())?;
    let client = super::exchange_client(params.exchange_id)?;
    let limit = clamp_limit(params.limit);
    let trades = client
        .fetch_recent_trades(params.symbol.trim(), limit)
        .await
        .map_err(|error| match error {
            open_trading_exchange::ExchangeError::Unsupported(message) => {
                MarketError::BadRequest(message)
            }
            other => MarketError::Exchange(other),
        })?;
    Ok(trades_to_json(
        &trades,
        params.exchange_id,
        &params.symbol,
        market_type,
    ))
}

#[must_use]
pub fn trades_to_json(
    trades: &[Trade],
    exchange_id: u64,
    symbol: &str,
    market_type: MarketType,
) -> JsonValue {
    serde_json::json!({
        "symbol": symbol.trim().to_uppercase(),
        "exchange_id": exchange_id,
        "market_type": market_type.as_str(),
        "trades": trades,
    })
}
