// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! `recognize_pattern` tool: same screenshot payloads as www → Rust `POST /llm/pattern/recognize`.

use rmcp::model::{CallToolResult, ContentBlock, ErrorCode, ErrorData as McpError};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::clients::RustApiClient;
use crate::tools::markets::optional_exchange_id_from_value;

/// Per-image metadata matching www `screenshot_image_entries`.
#[derive(Clone, Serialize, Deserialize, JsonSchema)]
pub struct ScreenshotImageEntryParams {
    pub index: usize,
    pub label: String,
    pub origin: String,
    #[serde(default)]
    pub timeframe: Option<String>,
    #[serde(default)]
    pub symbol: Option<String>,
    #[serde(default, deserialize_with = "optional_exchange_id_from_value")]
    pub exchange_id: Option<u64>,
    /// Use `patternReco` for the pattern-recognition chart capture (same as www).
    #[serde(default)]
    pub chart_type: Option<String>,
}

/// Visible chart window matching www `chart_viewport`.
#[derive(Clone, Serialize, Deserialize, JsonSchema)]
pub struct ChartViewportParams {
    #[serde(default)]
    pub bar_offset: Option<u32>,
    #[serde(default)]
    pub bar_count: Option<u32>,
    #[serde(default)]
    pub last_candle_index: Option<u32>,
    #[serde(default)]
    pub price_low: Option<f64>,
    #[serde(default)]
    pub price_high: Option<f64>,
}

#[derive(Clone, Serialize, Deserialize, JsonSchema)]
pub struct FinanceCandidateParams {
    pub id: String,
    #[serde(default)]
    pub reason: String,
}

/// Params for `recognize_pattern` (parity with www AI chat pattern reco context).
#[derive(Serialize, Deserialize, JsonSchema)]
pub struct RecognizePatternParams {
    /// Chart screenshot(s) as raw base64 or data URLs. Required; same as www `screenshot_images`.
    #[schemars(
        description = "Required chart screenshot(s) as raw base64 PNG (data-URL prefix allowed). Same as www screenshot_images."
    )]
    pub screenshot_images: Vec<String>,
    #[serde(default)]
    pub screenshot_image_entries: Option<Vec<ScreenshotImageEntryParams>>,
    #[serde(default)]
    pub symbol: Option<String>,
    #[serde(default, deserialize_with = "optional_exchange_id_from_value")]
    pub exchange_id: Option<u64>,
    #[serde(default)]
    pub exchange: Option<String>,
    #[serde(default)]
    pub market_type: Option<String>,
    #[serde(default)]
    pub timeframe: Option<String>,
    #[serde(default)]
    pub chart_viewport: Option<ChartViewportParams>,
    #[serde(default)]
    pub vision_provider: Option<String>,
    #[serde(default)]
    pub vision_model: Option<String>,
    #[serde(default)]
    pub request_pattern_illustration: Option<bool>,
    #[serde(default)]
    pub illustration_model: Option<String>,
    #[serde(default)]
    pub finance_candidates: Option<Vec<FinanceCandidateParams>>,
}

/// Calls Rust `POST /llm/pattern/recognize` (same vision path as in-app chat).
///
/// # Errors
/// Returns MCP error when screenshots are missing, Rust API is down, or the request fails.
pub async fn recognize_pattern(
    params: RecognizePatternParams,
    rust_api: &RustApiClient,
) -> Result<CallToolResult, McpError> {
    if params.screenshot_images.is_empty()
        || params.screenshot_images.iter().all(|s| s.trim().is_empty())
    {
        return Err(McpError::new(
            ErrorCode(-32602),
            "screenshot_images is required (pass the same chart screenshots the UI would send)",
            None,
        ));
    }

    let body = json!({
        "screenshot_images": params.screenshot_images,
        "screenshot_image_entries": params.screenshot_image_entries,
        "symbol": params.symbol,
        "exchange_id": params.exchange_id,
        "exchange": params.exchange,
        "market_type": params.market_type,
        "timeframe": params.timeframe,
        "chart_viewport": params.chart_viewport,
        "vision_provider": params.vision_provider,
        "vision_model": params.vision_model,
        "request_pattern_illustration": params.request_pattern_illustration.unwrap_or(false),
        "illustration_model": params.illustration_model,
        "finance_candidates": params.finance_candidates,
    });

    let value = rust_api
        .request_json(reqwest::Method::POST, "/llm/pattern/recognize", Some(&body))
        .await?;

    Ok(CallToolResult::success(vec![ContentBlock::text(
        serde_json::to_string(&value)
            .map_err(|e| McpError::new(ErrorCode(-32603), e.to_string(), None))?,
    )]))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_empty_screenshots_at_schema_level() {
        let params: RecognizePatternParams = serde_json::from_str(
            r#"{
                "screenshot_images": [],
                "symbol": "BTCUSDT"
            }"#,
        )
        .expect("parse");
        assert_eq!(params.screenshot_images, Vec::<String>::new());
    }

    #[test]
    fn deserializes_www_shaped_entries() {
        let params: RecognizePatternParams = serde_json::from_str(
            r#"{
                "screenshot_images": ["AAAA"],
                "screenshot_image_entries": [{
                    "index": 0,
                    "label": "Price · 4h",
                    "origin": "in view",
                    "chart_type": "patternReco",
                    "timeframe": "240",
                    "symbol": "BTCUSDT",
                    "exchange_id": 1
                }],
                "chart_viewport": {
                    "bar_offset": 0,
                    "bar_count": 120,
                    "last_candle_index": 100,
                    "price_low": 60000,
                    "price_high": 70000
                },
                "request_pattern_illustration": true
            }"#,
        )
        .expect("parse");
        assert_eq!(params.screenshot_images.len(), 1);
        let entry = &params.screenshot_image_entries.as_ref().unwrap()[0];
        assert_eq!(entry.chart_type.as_deref(), Some("patternReco"));
        assert_eq!(params.chart_viewport.as_ref().unwrap().bar_count, Some(120));
    }
}
