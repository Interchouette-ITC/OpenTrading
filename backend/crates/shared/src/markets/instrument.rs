// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Instrument parsing and exchange market-type validation.

use open_trading_exchange::{MarketType, descriptor_for_id};

use super::MarketError;

/// Parses wire market type; unknown explicit values default to spot.
#[must_use]
pub fn parse_market_type(value: &str) -> MarketType {
    MarketType::parse(Some(value))
}

/// Returns an error when `market_type` is missing or blank.
///
/// # Errors
///
/// Returns [`MarketError::BadRequest`] when the query param is absent or empty.
pub fn require_market_type(value: Option<&str>) -> Result<MarketType, MarketError> {
    let Some(raw) = value.map(str::trim).filter(|part| !part.is_empty()) else {
        return Err(MarketError::BadRequest(
            "market_type is required".to_string(),
        ));
    };
    Ok(parse_market_type(raw))
}

/// Parses required `market_type` and checks the exchange registry supports it.
///
/// # Errors
///
/// Returns [`MarketError::BadRequest`] when `market_type` is missing, `exchange_id` is unknown,
/// or the requested type is unsupported.
pub fn resolve_market_type(
    exchange_id: u64,
    market_type: Option<&str>,
) -> Result<MarketType, MarketError> {
    let parsed = require_market_type(market_type)?;
    ensure_market_type_supported(exchange_id, parsed)?;
    Ok(parsed)
}

/// Resolves `market_type` when provided; otherwise uses the exchange registry's first supported type.
///
/// # Errors
///
/// Returns [`MarketError::BadRequest`] when `exchange_id` is unknown, an explicit type is unsupported,
/// or the exchange lists no supported market types.
pub fn resolve_market_type_or_exchange_default(
    exchange_id: u64,
    market_type: Option<&str>,
) -> Result<MarketType, MarketError> {
    if market_type
        .map(str::trim)
        .is_some_and(|part| !part.is_empty())
    {
        return resolve_market_type(exchange_id, market_type);
    }
    let Some(descriptor) = descriptor_for_id(exchange_id) else {
        return Err(MarketError::BadRequest(format!(
            "unknown exchange_id: {exchange_id}"
        )));
    };
    let Some(default) = descriptor.supported_market_types.first().copied() else {
        return Err(MarketError::BadRequest(format!(
            "exchange_id {exchange_id} has no supported market types"
        )));
    };
    Ok(default)
}

/// Returns an error when the exchange does not list the requested market type.
///
/// # Errors
///
/// Returns [`MarketError::BadRequest`] when `exchange_id` is unknown or the market type is unsupported.
pub fn ensure_market_type_supported(
    exchange_id: u64,
    market_type: MarketType,
) -> Result<(), MarketError> {
    let Some(descriptor) = descriptor_for_id(exchange_id) else {
        return Err(MarketError::BadRequest(format!(
            "unknown exchange_id: {exchange_id}"
        )));
    };
    if descriptor.supported_market_types.contains(&market_type) {
        return Ok(());
    }
    Err(MarketError::BadRequest(format!(
        "exchange_id {exchange_id} does not support market_type {}",
        market_type.as_str()
    )))
}

#[cfg(test)]
mod tests {
    use super::{
        ensure_market_type_supported, parse_market_type, require_market_type, resolve_market_type,
        resolve_market_type_or_exchange_default,
    };
    use open_trading_exchange::MarketType;

    #[test]
    fn spot_supported_on_binance() {
        ensure_market_type_supported(1, MarketType::Spot).expect("spot ok");
    }

    #[test]
    fn perpetual_not_supported_on_binance_yet() {
        let err = ensure_market_type_supported(1, MarketType::Perpetual)
            .expect_err("perp not on binance spot registry");
        assert!(err.to_string().contains("does not support"));
    }

    #[test]
    fn perpetual_supported_on_hyperliquid() {
        ensure_market_type_supported(10, MarketType::Perpetual).expect("perp ok");
    }

    #[test]
    fn perpetual_supported_on_deribit() {
        ensure_market_type_supported(11, MarketType::Perpetual).expect("perp ok");
    }

    #[test]
    fn spot_not_supported_on_hyperliquid() {
        let err = ensure_market_type_supported(10, MarketType::Spot).expect_err("spot rejected");
        assert!(err.to_string().contains("does not support"));
    }

    #[test]
    fn parse_unknown_defaults_spot() {
        assert_eq!(parse_market_type("spot"), MarketType::Spot);
        assert_eq!(parse_market_type("perp"), MarketType::Perpetual);
    }

    #[test]
    fn require_rejects_missing_market_type() {
        let err = require_market_type(None).expect_err("missing");
        assert!(err.to_string().contains("required"));
    }

    #[test]
    fn resolve_rejects_missing_market_type() {
        let err = resolve_market_type(1, None).expect_err("missing");
        assert!(err.to_string().contains("required"));
    }

    #[test]
    fn resolve_or_default_spot_on_binance_when_missing() {
        assert_eq!(
            resolve_market_type_or_exchange_default(1, None).expect("binance"),
            MarketType::Spot
        );
    }

    #[test]
    fn resolve_or_default_perpetual_on_hyperliquid_when_missing() {
        assert_eq!(
            resolve_market_type_or_exchange_default(10, None).expect("hyperliquid"),
            MarketType::Perpetual
        );
    }

    #[test]
    fn resolve_or_default_honors_explicit_type() {
        assert_eq!(
            resolve_market_type_or_exchange_default(10, Some("perpetual")).expect("explicit"),
            MarketType::Perpetual
        );
    }
}
