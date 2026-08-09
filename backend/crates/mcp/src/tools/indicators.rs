// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Indicator tools (MACD, RSI, MFI) built on top of `market_ohlc`. Returns OHLC+volume plus indicator series.

use rmcp::model::{CallToolResult, ContentBlock, ErrorCode, ErrorData as McpError};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use tracing::warn;

use crate::error;
use crate::tools::markets::exchange_id_from_value;
use open_trading_indicators::{Ohlcv, macd, mfi, rsi};

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct IndicatorBundleParams {
    pub symbol: String,
    pub interval: String,
    #[serde(deserialize_with = "exchange_id_from_value")]
    pub exchange_id: u64,
    #[serde(default)]
    pub limit: Option<u16>,
    #[serde(default)]
    pub macd_fast: Option<u16>,
    #[serde(default)]
    pub macd_slow: Option<u16>,
    #[serde(default)]
    pub macd_signal: Option<u16>,
    #[serde(default)]
    pub rsi_period: Option<u16>,
    #[serde(default)]
    pub mfi_period: Option<u16>,
}

fn parse_ohlcv(values: &[serde_json::Value]) -> Vec<Ohlcv> {
    values
        .iter()
        .filter_map(|v| {
            let open = v.get("open")?.as_f64()?;
            let high = v.get("high")?.as_f64()?;
            let low = v.get("low")?.as_f64()?;
            let close = v.get("close")?.as_f64()?;
            let volume = v.get("volume")?.as_f64()?;
            Some(Ohlcv::new(open, high, low, close, volume))
        })
        .collect()
}

/// Combined indicator bundle for one symbol/interval: OHLC+volume plus MACD, RSI, MFI.
pub async fn indicator_bundle(params: IndicatorBundleParams) -> Result<CallToolResult, McpError> {
    let exchange_id = params.exchange_id;
    let symbol = params.symbol.trim();
    let interval = params.interval.trim();

    let macd_fast = params.macd_fast.unwrap_or(12) as usize;
    let macd_slow = params.macd_slow.unwrap_or(26) as usize;
    let macd_signal = params.macd_signal.unwrap_or(9) as usize;
    let rsi_period = params.rsi_period.unwrap_or(14) as usize;
    let mfi_period = params.mfi_period.unwrap_or(14) as usize;

    let raw_ohlc = shared::markets::market_ohlc_response(
        exchange_id,
        symbol,
        Some(interval),
        params.limit,
        Some("spot"),
    )
    .await
    .map_err(|e| {
        warn!(
            symbol = %symbol,
            interval = %interval,
            exchange_id = exchange_id,
            error = %e,
            "indicator_bundle market_ohlc failed"
        );
        error::market_error_to_mcp(&e, exchange_id)
    })?;

    let ohlcv = parse_ohlcv(&raw_ohlc);
    if ohlcv.is_empty() {
        return Err(McpError::new(
            ErrorCode(-32603),
            "indicator_bundle: no OHLC data available".to_string(),
            None,
        ));
    }

    let closes: Vec<f64> = ohlcv.iter().map(|c| c.close).collect();
    let macd_series = macd(&closes, macd_fast, macd_slow, macd_signal);
    let rsi_series = rsi(&closes, rsi_period);
    let mfi_series = mfi(&ohlcv, mfi_period);

    let macd_json: Vec<serde_json::Value> = macd_series
        .iter()
        .enumerate()
        .map(|(index, point)| {
            serde_json::json!({
                "index": index,
                "macd": point.macd,
                "signal": point.signal,
                "hist": point.histogram,
            })
        })
        .collect();

    let rsi_json: Vec<serde_json::Value> = rsi_series
        .iter()
        .enumerate()
        .map(|(index, value)| serde_json::json!({ "index": index, "rsi": value }))
        .collect();

    let mfi_json: Vec<serde_json::Value> = mfi_series
        .iter()
        .enumerate()
        .map(|(index, value)| serde_json::json!({ "index": index, "mfi": value }))
        .collect();

    let payload = serde_json::json!({
        "symbol": symbol,
        "interval": interval,
        "exchange_id": exchange_id,
        "ohlcv": raw_ohlc,
        "macd": macd_json,
        "rsi": rsi_json,
        "mfi": mfi_json,
    });

    Ok(CallToolResult::success(vec![ContentBlock::text(
        serde_json::to_string(&payload)
            .map_err(|e| McpError::new(ErrorCode(-32603), e.to_string(), None))?,
    )]))
}
