// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Performance tools built on top of `market_ohlc`. Returns trend-style performance windows.

use rmcp::model::{CallToolResult, ContentBlock, ErrorCode, ErrorData as McpError};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use tracing::warn;

use crate::error;
use crate::tools::markets::exchange_id_from_value;
use open_trading_indicators::{Ohlcv, compute_period_returns, window_summary};

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct PerformanceBundleParams {
    pub symbol: String,
    #[serde(deserialize_with = "exchange_id_from_value")]
    pub exchange_id: u64,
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

fn performance_summary_json(window: &[Ohlcv]) -> Option<serde_json::Value> {
    window_summary(window).map(|s| {
        serde_json::json!({
            "start_price": s.start_price,
            "end_price": s.end_price,
            "change_abs": s.change_abs,
            "change_pct": s.change_pct,
            "high_price": s.high_price,
            "low_price": s.low_price,
            "volume_sum": s.volume_sum,
        })
    })
}

/// Panel-style performance (1D, 1W, 1M, 3M, 6M, 1Y) from all 1d closes.
fn panel_periods_json(raw_ohlc_1d: &[serde_json::Value]) -> Option<serde_json::Value> {
    let closes: Vec<f64> = raw_ohlc_1d
        .iter()
        .filter_map(|v| v.get("close").and_then(serde_json::Value::as_f64))
        .collect();
    if closes.is_empty() {
        return None;
    }
    let periods = compute_period_returns(&closes);
    Some(serde_json::json!({
        "1D": periods.one_d,
        "1W": periods.one_w,
        "1M": periods.one_m,
        "3M": periods.three_m,
        "6M": periods.six_m,
        "1Y": periods.one_y,
    }))
}

/// Trend-style performance windows using fixed lookbacks.
async fn trend_windows_json(
    exchange_id: u64,
    symbol: &str,
) -> Result<
    (
        Option<serde_json::Value>,
        Option<serde_json::Value>,
        Option<serde_json::Value>,
        Option<serde_json::Value>,
        Option<serde_json::Value>,
    ),
    McpError,
> {
    const DAYS_PER_YEAR: usize = 366;
    const LAST_24D_1D_BARS: usize = 24;
    const LAST_WEEK_4H_BARS: usize = 42;
    const LAST_DAY_1H_BARS: usize = 24;
    const LAST_6H_15M_BARS: usize = 24;

    let mut perf_last_24d_1d: Option<serde_json::Value> = None;
    let mut perf_last_week_4h: Option<serde_json::Value> = None;
    let mut perf_last_day_1h: Option<serde_json::Value> = None;
    let mut perf_last_6h_15m: Option<serde_json::Value> = None;
    let mut perf_yearly: Option<serde_json::Value> = None;

    for interval in ["1d", "4h", "1h", "15m"] {
        let raw_ohlc = shared::markets::market_ohlc_response(
            exchange_id,
            symbol,
            Some(interval),
            None,
            Some("spot"),
        )
        .await
        .map_err(|e| {
            warn!(
                symbol = %symbol,
                exchange_id = exchange_id,
                error = %e,
                "performance_bundle market_ohlc failed"
            );
            error::market_error_to_mcp(&e, exchange_id)
        })?;

        let len = raw_ohlc.len();
        if len == 0 {
            continue;
        }

        match interval {
            "1d" => {
                let ohlcv_all = parse_ohlcv(&raw_ohlc);
                if len >= LAST_24D_1D_BARS {
                    let start = len - LAST_24D_1D_BARS;
                    if let Some(json) = performance_summary_json(&ohlcv_all[start..]) {
                        perf_last_24d_1d = Some(json);
                    }
                }
                if len >= DAYS_PER_YEAR {
                    let start = len - DAYS_PER_YEAR;
                    if let Some(json) = performance_summary_json(&ohlcv_all[start..]) {
                        perf_yearly = Some(json);
                    }
                }
            }
            "4h" if len >= LAST_WEEK_4H_BARS => {
                let start = len - LAST_WEEK_4H_BARS;
                let ohlcv = parse_ohlcv(&raw_ohlc[start..]);
                if let Some(json) = performance_summary_json(&ohlcv) {
                    perf_last_week_4h = Some(json);
                }
            }
            "1h" if len >= LAST_DAY_1H_BARS => {
                let start = len - LAST_DAY_1H_BARS;
                let ohlcv = parse_ohlcv(&raw_ohlc[start..]);
                if let Some(json) = performance_summary_json(&ohlcv) {
                    perf_last_day_1h = Some(json);
                }
            }
            "15m" if len >= LAST_6H_15M_BARS => {
                let start = len - LAST_6H_15M_BARS;
                let ohlcv = parse_ohlcv(&raw_ohlc[start..]);
                if let Some(json) = performance_summary_json(&ohlcv) {
                    perf_last_6h_15m = Some(json);
                }
            }
            _ => {}
        }
    }

    Ok((
        perf_last_24d_1d,
        perf_last_week_4h,
        perf_last_day_1h,
        perf_last_6h_15m,
        perf_yearly,
    ))
}

/// Performance windows for a symbol:
/// - Panel-style daily performance: `performance_panel_1d` with `1D`, `1W`, `1M`, `3M`, `6M`, `1Y`.
/// - Trend-style windows: `trend_last_24d_1d`, `trend_last_week_4h`, `trend_last_day_1h`, `trend_last_6h_15m`, `trend_yearly`.
pub async fn performance_bundle(
    params: PerformanceBundleParams,
) -> Result<CallToolResult, McpError> {
    let exchange_id = params.exchange_id;
    let symbol = params.symbol.trim();

    // Panel-style performance from 1d candles.
    let raw_ohlc_1d =
        shared::markets::market_ohlc_response(exchange_id, symbol, Some("1d"), None, Some("spot"))
            .await
            .map_err(|e| {
                warn!(
                    symbol = %symbol,
                    exchange_id = exchange_id,
                    error = %e,
                    "performance_bundle market_ohlc 1d failed"
                );
                error::market_error_to_mcp(&e, exchange_id)
            })?;
    let panel_periods = panel_periods_json(&raw_ohlc_1d);

    // Trend-style windows over 1d/4h/1h/15m.
    let (perf_last_24d_1d, perf_last_week_4h, perf_last_day_1h, perf_last_6h_15m, perf_yearly) =
        trend_windows_json(exchange_id, symbol).await?;

    let payload = serde_json::json!({
        "symbol": symbol,
        "exchange_id": exchange_id,
        "performance_panel_1d": panel_periods,
        "trend_last_24d_1d": perf_last_24d_1d,
        "trend_last_week_4h": perf_last_week_4h,
        "trend_last_day_1h": perf_last_day_1h,
        "trend_last_6h_15m": perf_last_6h_15m,
        "trend_yearly": perf_yearly,
    });

    Ok(CallToolResult::success(vec![ContentBlock::text(
        serde_json::to_string(&payload)
            .map_err(|e| McpError::new(ErrorCode(-32603), e.to_string(), None))?,
    )]))
}
