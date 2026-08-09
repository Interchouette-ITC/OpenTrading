// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! `compute_plan_levels`: Nest-shaped plan JSON from OHLC + ticker (fixed %).
//!
//! Params match what finance/chat can supply when calling this helper:
//! `symbol`, `timeframe` (toolbar or API interval), `exchange_id`, optional
//! `market_type`, optional `sentiment_hint` (`bullish`/`bearish`/`neutral`),
//! and required `context_summary` (empty string when none).
//!
//! UI “generate trading plan” is [`generate_trading_plan`] (finance `request_plan` path).

use rmcp::model::{CallToolResult, ContentBlock, ErrorData as McpError};
use schemars::JsonSchema;
use serde::{Deserialize, Deserializer, Serialize};

use super::markets::exchange_id_from_value;
use crate::clients::RustApiClient;

/// Deserializes `context_summary`; null or missing becomes empty string.
pub fn context_summary_from_value<'de, D>(d: D) -> Result<String, D::Error>
where
    D: Deserializer<'de>,
{
    let v = Option::<serde_json::Value>::deserialize(d)?;
    match v {
        None | Some(serde_json::Value::Null) => Ok(String::new()),
        Some(serde_json::Value::String(s)) => Ok(s),
        Some(_) => Err(serde::de::Error::custom(
            "context_summary must be a string; use empty string if none",
        )),
    }
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct ComputePlanLevelsParams {
    /// Trading pair (e.g. BTCUSDT). Same as www chat Symbol context.
    #[schemars(description = "Trading pair (e.g. BTCUSDT).")]
    pub symbol: String,
    /// Chart timeframe: toolbar values (`60`, `240`, `1D`) or API intervals (`1h`, `4h`, `1d`).
    #[schemars(
        description = "Chart timeframe: toolbar (1, 3, 5, 15, 30, 60, 120, 240, 480, 720, 1D, 1W, 1M, 3M) or API interval (1m…1d, 1w, 1M, 3M)."
    )]
    pub timeframe: String,
    /// Exchange id from `list_exchanges`.
    #[serde(deserialize_with = "exchange_id_from_value")]
    #[schemars(description = "Exchange id from list_exchanges.")]
    pub exchange_id: u64,
    /// Market type (`spot` or `perpetual`); defaults to exchange primary when omitted.
    #[serde(default)]
    #[schemars(description = "spot or perpetual; omit to use exchange primary type.")]
    pub market_type: Option<String>,
    /// User sentiment hint (same as www `user_sentiment`: bullish, bearish, neutral).
    #[serde(default)]
    #[schemars(description = "Optional sentiment hint: bullish, bearish, or neutral.")]
    pub sentiment_hint: Option<String>,
    /// One-line summary from prior analysis; empty string when none.
    #[serde(default, deserialize_with = "context_summary_from_value")]
    #[schemars(
        description = "One-line summary from prior analysis; use empty string if none. Never null."
    )]
    pub context_summary: String,
}

fn not_a_plan_result(reason: impl AsRef<str>) -> CallToolResult {
    let out = serde_json::json!({ "not_a_plan": true, "reason": reason.as_ref() });
    CallToolResult::success(vec![ContentBlock::text(out.to_string())])
}

/// Maps www toolbar timeframe or API interval to a canonical OHLC interval.
///
/// Same mapping as the Rust chat stream (`map_timeframe_to_interval`).
#[must_use]
pub fn resolve_plan_ohlc_interval(tf: &str) -> Option<&'static str> {
    let t = tf.trim();
    match t {
        "1" => Some("1m"),
        "3" => Some("3m"),
        "5" => Some("5m"),
        "15" => Some("15m"),
        "30" => Some("30m"),
        "60" => Some("1h"),
        "120" => Some("2h"),
        "240" => Some("4h"),
        "480" => Some("8h"),
        "720" => Some("12h"),
        "1D" | "1d" => Some("1d"),
        "1W" | "1w" => Some("1w"),
        "1M" => Some("1M"),
        "3M" => Some("3M"),
        _ => shared::markets::ALL_OHLC_INTERVALS
            .iter()
            .find(|&&interval| interval == t)
            .copied(),
    }
}

fn direction_from_ohlc_and_sentiment(
    first_open: f64,
    last_close: f64,
    sentiment_hint: Option<&String>,
) -> &'static str {
    let mut direction = if last_close >= first_open {
        "LONG"
    } else {
        "SHORT"
    };
    if let Some(sent) = sentiment_hint.map(|s| s.to_lowercase()) {
        if sent.contains("bear") || sent.contains("short") {
            direction = "SHORT";
        } else if sent.contains("bull") || sent.contains("long") {
            direction = "LONG";
        }
    }
    direction
}

fn plan_entries(direction: &str, last_price: f64) -> (String, Vec<String>, String) {
    let (entry, targets, invalidation) = if direction == "LONG" {
        (
            format!("near {:.6}", last_price * 0.995),
            vec![
                format!("{:.6}", last_price * 1.02),
                format!("{:.6}", last_price * 1.04),
            ],
            format!("below {:.6}", last_price * 0.97),
        )
    } else {
        (
            format!("near {:.6}", last_price * 1.005),
            vec![
                format!("{:.6}", last_price * 0.98),
                format!("{:.6}", last_price * 0.96),
            ],
            format!("above {:.6}", last_price * 1.03),
        )
    };
    (entry, targets, invalidation)
}

fn build_plan_json(
    direction: &str,
    entry: &str,
    targets: &[String],
    invalidation: &str,
    timing: &str,
    context_summary: &str,
) -> serde_json::Value {
    let mut plan = serde_json::json!({
        "direction": direction,
        "entry": entry,
        "targets": targets,
        "invalidation": invalidation,
        "timing": timing,
    });
    if !context_summary.trim().is_empty() {
        plan["context_summary"] = serde_json::Value::String(context_summary.to_string());
    }
    plan
}

/// Builds Nest-shaped plan level JSON from OHLC slope and fixed % of last price.
///
/// # Errors
/// Returns MCP error only for JSON serialization failures; missing data yields `not_a_plan`.
pub async fn compute_plan_levels(
    params: ComputePlanLevelsParams,
) -> Result<CallToolResult, McpError> {
    let symbol = params.symbol.trim();
    let timeframe_raw = params.timeframe.trim();
    if symbol.is_empty() || timeframe_raw.is_empty() {
        return Ok(not_a_plan_result("symbol and timeframe are required"));
    }

    let Some(ohlc_interval) = resolve_plan_ohlc_interval(timeframe_raw) else {
        return Ok(not_a_plan_result(format!(
            "unsupported timeframe: {timeframe_raw}; use toolbar values (60, 240, 1D, …) or API intervals (1h, 4h, 1d, …)"
        )));
    };

    let exchange_id = params.exchange_id;
    let market_type = params.market_type.as_deref();
    if let Err(e) =
        shared::markets::resolve_market_type_or_exchange_default(exchange_id, market_type)
    {
        return Ok(not_a_plan_result(e.to_string()));
    }

    let candles = match shared::markets::market_ohlc_response(
        exchange_id,
        symbol,
        Some(ohlc_interval),
        Some(shared::markets::DEFAULT_OHLC_LIMIT),
        market_type,
    )
    .await
    {
        Ok(c) if !c.is_empty() => c,
        Ok(_) => return Ok(not_a_plan_result("no OHLC data available")),
        Err(e) => return Ok(not_a_plan_result(e.to_string())),
    };

    let first_open = candles
        .first()
        .and_then(|c| c.get("open").and_then(serde_json::Value::as_f64));
    let last_close = candles
        .last()
        .and_then(|c| c.get("close").and_then(serde_json::Value::as_f64));
    let (Some(first_open), Some(last_close)) = (first_open, last_close) else {
        return Ok(not_a_plan_result("OHLC candles missing open/close"));
    };

    let fallback_price = last_close.max(first_open);
    let last_price = shared::markets::market_by_symbol_response(exchange_id, symbol, market_type)
        .await
        .ok()
        .and_then(|ticker| ticker.get("last_price").and_then(serde_json::Value::as_f64))
        .unwrap_or(fallback_price);

    let direction =
        direction_from_ohlc_and_sentiment(first_open, last_close, params.sentiment_hint.as_ref());
    let (entry, targets, invalidation) = plan_entries(direction, last_price);
    let plan = build_plan_json(
        direction,
        &entry,
        &targets,
        &invalidation,
        timeframe_raw,
        &params.context_summary,
    );

    Ok(CallToolResult::success(vec![ContentBlock::text(
        plan.to_string(),
    )]))
}

/// Params for UI-equivalent `generate_trading_plan` (`request_plan` finance+chat path).
#[derive(Serialize, Deserialize, JsonSchema)]
pub struct GenerateTradingPlanParams {
    #[schemars(description = "Trading pair (e.g. BTCUSDT).")]
    pub symbol: String,
    #[schemars(
        description = "Chart timeframe: toolbar (1, 3, 5, 15, 30, 60, 120, 240, 480, 720, 1D, 1W, 1M, 3M) or API interval (1m…1d, 1w, 1M, 3M)."
    )]
    pub timeframe: String,
    #[serde(deserialize_with = "exchange_id_from_value")]
    #[schemars(description = "Exchange id from list_exchanges.")]
    pub exchange_id: u64,
    #[serde(default)]
    #[schemars(description = "spot or perpetual; omit to use exchange primary type.")]
    pub market_type: Option<String>,
    #[serde(default)]
    #[schemars(description = "Freeform user message; default asks for a structured plan.")]
    pub message: Option<String>,
    #[serde(default)]
    #[schemars(
        description = "Optional sentiment: bullish, bearish, or neutral (www user_sentiment)."
    )]
    pub user_sentiment: Option<String>,
    #[serde(default)]
    #[schemars(description = "Finance LLM provider id (default ollama or chat_provider).")]
    pub finance_provider: Option<String>,
    #[serde(default)]
    #[schemars(description = "Finance model id; else FINANCE_*_MODEL env.")]
    pub finance_model: Option<String>,
    #[serde(default)]
    #[schemars(description = "Chat LLM provider id (default ollama).")]
    pub chat_provider: Option<String>,
    #[serde(default)]
    #[schemars(description = "Chat model id; else CHAT_*_MODEL / FINANCE_*_MODEL env.")]
    pub chat_model: Option<String>,
    #[serde(default)]
    pub openai_api_key: Option<String>,
    #[serde(default)]
    pub anthropic_api_key: Option<String>,
    #[serde(default)]
    pub ollama_base_url: Option<String>,
}

/// Runs www-equivalent `request_plan` via Rust `POST /llm/trading-plan`.
///
/// # Errors
/// Returns MCP error when the Rust API is down or the request fails.
pub async fn generate_trading_plan(
    params: GenerateTradingPlanParams,
    rust_api: &RustApiClient,
) -> Result<CallToolResult, McpError> {
    use rmcp::model::ErrorCode;

    let credentials = serde_json::json!({
        "openai_api_key": params.openai_api_key,
        "anthropic_api_key": params.anthropic_api_key,
        "ollama_base_url": params.ollama_base_url,
    });
    let body = serde_json::json!({
        "symbol": params.symbol,
        "timeframe": params.timeframe,
        "exchange_id": params.exchange_id,
        "market_type": params.market_type,
        "message": params.message,
        "user_sentiment": params.user_sentiment,
        "finance_provider": params.finance_provider,
        "finance_model": params.finance_model,
        "chat_provider": params.chat_provider,
        "chat_model": params.chat_model,
        "credentials": credentials,
    });

    let value = rust_api
        .request_json(reqwest::Method::POST, "/llm/trading-plan", Some(&body))
        .await?;

    Ok(CallToolResult::success(vec![ContentBlock::text(
        serde_json::to_string(&value)
            .map_err(|e| McpError::new(ErrorCode(-32603), e.to_string(), None))?,
    )]))
}

#[cfg(test)]
mod tests {
    use super::*;
    use schemars::schema_for;

    #[test]
    fn context_summary_null_deserializes_to_empty() {
        let json = r#"{
            "symbol": "BTCUSDT",
            "timeframe": "4h",
            "exchange_id": 1,
            "context_summary": null
        }"#;
        let params: ComputePlanLevelsParams = serde_json::from_str(json).unwrap();
        assert_eq!(params.context_summary, "");
    }

    #[test]
    fn context_summary_omitted_deserializes_to_empty() {
        let json = r#"{
            "symbol": "BTCUSDT",
            "timeframe": "4h",
            "exchange_id": 1
        }"#;
        let params: ComputePlanLevelsParams = serde_json::from_str(json).unwrap();
        assert_eq!(params.context_summary, "");
        assert!(params.sentiment_hint.is_none());
        assert!(params.market_type.is_none());
    }

    #[test]
    fn sentiment_and_market_type_deserialize() {
        let json = r#"{
            "symbol": "BTCUSDT",
            "timeframe": "240",
            "exchange_id": 1,
            "market_type": "spot",
            "sentiment_hint": "bullish",
            "context_summary": "4h higher lows"
        }"#;
        let params: ComputePlanLevelsParams = serde_json::from_str(json).unwrap();
        assert_eq!(params.market_type.as_deref(), Some("spot"));
        assert_eq!(params.sentiment_hint.as_deref(), Some("bullish"));
        assert_eq!(params.context_summary, "4h higher lows");
    }

    #[test]
    fn schema_exposes_product_fields() {
        let schema = schema_for!(ComputePlanLevelsParams);
        let value = serde_json::to_value(&schema).unwrap();
        let props = value
            .pointer("/properties")
            .and_then(|p| p.as_object())
            .expect("schema properties");
        let ctx = props
            .get("context_summary")
            .expect("context_summary in schema");
        assert_eq!(ctx.get("type"), Some(&serde_json::json!("string")));
        assert!(ctx.get("nullable").is_none());
        assert!(
            props.contains_key("sentiment_hint"),
            "sentiment_hint must be in MCP schema for external clients"
        );
        assert!(
            props.contains_key("market_type"),
            "market_type must be in MCP schema"
        );
    }

    #[test]
    fn resolve_plan_ohlc_interval_maps_toolbar_and_api() {
        assert_eq!(resolve_plan_ohlc_interval("240"), Some("4h"));
        assert_eq!(resolve_plan_ohlc_interval("60"), Some("1h"));
        assert_eq!(resolve_plan_ohlc_interval("1D"), Some("1d"));
        assert_eq!(resolve_plan_ohlc_interval("1d"), Some("1d"));
        assert_eq!(resolve_plan_ohlc_interval("4h"), Some("4h"));
        assert_eq!(resolve_plan_ohlc_interval("1"), Some("1m"));
        assert!(resolve_plan_ohlc_interval("not-a-tf").is_none());
    }

    #[test]
    fn direction_respects_sentiment_and_uses_product_casing() {
        let bearish = "bearish".to_string();
        let bullish = "bullish".to_string();
        assert_eq!(
            direction_from_ohlc_and_sentiment(100.0, 110.0, Some(&bearish)),
            "SHORT"
        );
        assert_eq!(
            direction_from_ohlc_and_sentiment(100.0, 90.0, Some(&bullish)),
            "LONG"
        );
        assert_eq!(
            direction_from_ohlc_and_sentiment(100.0, 110.0, None),
            "LONG"
        );
    }

    #[test]
    fn build_plan_json_has_nest_required_fields() {
        let plan = build_plan_json(
            "LONG",
            "near 1",
            &["1.02".into(), "1.04".into()],
            "below 0.97",
            "240",
            "prior bias long",
        );
        assert_eq!(plan["direction"], "LONG");
        assert!(plan["entry"].as_str().is_some());
        assert!(plan["targets"].as_array().is_some_and(|t| !t.is_empty()));
        assert!(plan["invalidation"].as_str().is_some());
        assert_eq!(plan["timing"], "240");
        assert_eq!(plan["context_summary"], "prior bias long");
    }

    #[tokio::test]
    async fn golden_smoke_plan_shape_for_btcusdt() {
        let result = compute_plan_levels(ComputePlanLevelsParams {
            symbol: "BTCUSDT".into(),
            timeframe: "240".into(),
            exchange_id: 1,
            market_type: Some("spot".into()),
            sentiment_hint: Some("neutral".into()),
            context_summary: String::new(),
        })
        .await
        .expect("tool result");
        let text = result
            .content
            .iter()
            .find_map(|c| c.as_text().map(|t| t.text.clone()))
            .expect("text content");
        let plan: serde_json::Value = serde_json::from_str(&text).expect("json");
        if plan.get("not_a_plan") == Some(&serde_json::json!(true)) {
            // Offline / exchange failure is acceptable in CI; shape still documented by unit tests.
            return;
        }
        for key in ["direction", "entry", "targets", "invalidation", "timing"] {
            assert!(plan.get(key).is_some(), "missing {key}");
        }
        let direction = plan["direction"].as_str().unwrap();
        assert!(
            direction == "LONG" || direction == "SHORT",
            "direction must be LONG/SHORT, got {direction}"
        );
        assert_ne!(plan["targets"].as_array().unwrap().len(), 0);
        assert_eq!(plan["timing"], "240");
    }
}
