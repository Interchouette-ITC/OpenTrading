// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Single place to resolve `exchange_id` to client and to list all exchanges. Used by API and MCP.

use std::sync::Arc;

use open_trading_exchange::{
    Exchange, ExchangeCapabilities, MarketDataClient, SymbolFormat, market_data_client,
};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use super::MarketError;
use super::ohlc::supported_ohlc_intervals;

/// One exchange in the list returned by API and MCP (id + display label).
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ExchangeEntry {
    pub exchange_id: u64,
    pub exchange: String,
    pub supported_intervals: Vec<String>,
    pub capabilities: ExchangeCapabilities,
    /// Spot trade deep-link template (`{symbol}` or `{pair}` placeholders).
    pub trade_url_template: String,
    pub symbol_format: SymbolFormat,
    pub supported_market_types: Vec<String>,
}

/// Returns the exchange client for the given id. Same logic for API and MCP.
///
/// # Errors
///
/// Returns `MarketError::BadRequest` when `exchange_id` is unknown.
pub fn exchange_client(exchange_id: u64) -> Result<Arc<dyn MarketDataClient>, MarketError> {
    Exchange::from_id(exchange_id)
        .map(market_data_client)
        .ok_or_else(|| MarketError::BadRequest(format!("unknown exchange_id: {exchange_id}")))
}

/// Returns all exchanges as (id, client). Same list for API and MCP.
#[must_use]
pub fn all_exchanges() -> Vec<(u64, Arc<dyn MarketDataClient>)> {
    open_trading_exchange::enabled_descriptors()
        .map(|d| (d.exchange as u64, market_data_client(d.exchange)))
        .collect()
}

/// Returns supported exchanges as id + label for API and MCP.
#[must_use]
pub fn list_exchanges() -> Vec<ExchangeEntry> {
    open_trading_exchange::enabled_descriptors()
        .map(|d| {
            let exchange_id = d.exchange as u64;
            ExchangeEntry {
                exchange_id,
                exchange: d.label.to_string(),
                supported_intervals: supported_ohlc_intervals(exchange_id)
                    .into_iter()
                    .map(str::to_string)
                    .collect(),
                capabilities: d.capabilities,
                trade_url_template: d.trade_url_template.to_string(),
                symbol_format: d.symbol_format,
                supported_market_types: d
                    .supported_market_types
                    .iter()
                    .map(|market_type| market_type.as_str().to_string())
                    .collect(),
            }
        })
        .collect()
}

/// Comma-separated list of valid exchange ids for error messages and tool descriptions.
#[must_use]
pub fn exchange_ids_hint() -> String {
    list_exchanges()
        .iter()
        .map(|e| e.exchange_id.to_string())
        .collect::<Vec<_>>()
        .join(", ")
}

/// Applies default interval and limit when omitted. Same defaults for API and MCP.
#[must_use]
pub fn ohlc_params(interval: Option<&str>, limit: Option<u16>) -> (String, u16) {
    let interval = interval.unwrap_or(super::DEFAULT_OHLC_INTERVAL).to_string();
    let limit = limit.unwrap_or(super::DEFAULT_OHLC_LIMIT);
    (interval, limit)
}

#[cfg(test)]
mod tests {
    use super::{exchange_ids_hint, list_exchanges};
    use open_trading_exchange::MarketType;

    #[test]
    fn bitunix_spot_is_disabled_in_exchange_list() {
        let list = list_exchanges();
        assert!(!list.iter().any(|entry| entry.exchange_id == 13));
    }

    #[test]
    fn list_exchanges_includes_supported_intervals() {
        let list = list_exchanges();
        assert_eq!(list.len(), 12);
        let coinbase = list.iter().find(|e| e.exchange_id == 3).expect("coinbase");
        assert!(!coinbase.supported_intervals.iter().any(|i| i == "8h"));
        assert!(!coinbase.supported_intervals.iter().any(|i| i == "12h"));
        let binance = list.iter().find(|e| e.exchange_id == 1).expect("binance");
        assert!(binance.supported_intervals.iter().any(|i| i == "12h"));
        assert!(binance.trade_url_template.contains("binance.com"));
        assert_eq!(
            binance.symbol_format,
            open_trading_exchange::SymbolFormat::Concat
        );
        assert_eq!(
            binance.supported_market_types,
            vec![MarketType::Spot.as_str().to_string()]
        );
    }

    #[test]
    fn exchange_ids_hint_lists_all_registered() {
        assert_eq!(exchange_ids_hint(), "1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12");
    }

    #[test]
    fn hyperliquid_supports_perpetual_only() {
        let list = list_exchanges();
        let hyperliquid = list.iter().find(|e| e.exchange_id == 10).expect("hl");
        assert_eq!(
            hyperliquid.supported_market_types,
            vec![MarketType::Perpetual.as_str().to_string()]
        );
    }

    #[test]
    fn deribit_supports_perpetual_only() {
        let list = list_exchanges();
        let deribit = list.iter().find(|e| e.exchange_id == 11).expect("deribit");
        assert_eq!(
            deribit.supported_market_types,
            vec![MarketType::Perpetual.as_str().to_string()]
        );
        assert!(!deribit.supported_intervals.iter().any(|i| i == "8h"));
        assert!(deribit.supported_intervals.iter().any(|i| i == "1w"));
        assert!(deribit.supported_intervals.iter().any(|i| i == "3M"));
    }

    #[test]
    fn registered_exchanges_include_spot_and_perpetual() {
        let list = list_exchanges();
        assert!(list.iter().any(|entry| {
            entry.supported_market_types == vec![MarketType::Spot.as_str().to_string()]
        }));
        assert!(list.iter().any(|entry| {
            entry.supported_market_types == vec![MarketType::Perpetual.as_str().to_string()]
        }));
    }
}
