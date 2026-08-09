// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! HTTP pattern recognition invoke for MCP and other non-WS clients.

use actix_web::{HttpResponse, post, web::Json};
use serde::{Deserialize, Serialize};

use crate::error::ApiError;
use crate::routes::handlers::llm::{
    ChartViewportDto, LlmRequestCredentials, ScreenshotImageEntryDto,
};
use crate::routes::handlers::llm_stream::{
    PatternCandidate, PatternInvokeParams, invoke_pattern_recognition,
};

type ActixResult<T, E> = Result<T, E>;

/// Request body for `POST /llm/pattern/recognize` (same inputs as www pattern reco context).
#[derive(Deserialize)]
pub struct PatternRecognizeRequest {
    /// Raw base64 chart images (data-URL prefix allowed). Required, non-empty.
    pub screenshot_images: Vec<String>,
    #[serde(default)]
    pub screenshot_image_entries: Option<Vec<ScreenshotImageEntryDto>>,
    #[serde(default)]
    pub symbol: Option<String>,
    #[serde(default)]
    pub exchange_id: Option<u64>,
    #[serde(default)]
    pub exchange: Option<String>,
    #[serde(default)]
    pub market_type: Option<String>,
    #[serde(default)]
    pub timeframe: Option<String>,
    #[serde(default)]
    pub chart_viewport: Option<ChartViewportDto>,
    #[serde(default)]
    pub vision_provider: Option<String>,
    #[serde(default)]
    pub vision_model: Option<String>,
    #[serde(default)]
    pub request_pattern_illustration: Option<bool>,
    #[serde(default)]
    pub illustration_model: Option<String>,
    #[serde(default)]
    pub credentials: Option<LlmRequestCredentials>,
    #[serde(default)]
    pub finance_candidates: Option<Vec<FinanceCandidateDto>>,
}

#[derive(Deserialize)]
pub struct FinanceCandidateDto {
    pub id: String,
    #[serde(default)]
    pub reason: String,
}

/// Response body: patterns payload matching WS `pattern` frame + optional illustration.
#[derive(Serialize)]
pub struct PatternRecognizeResponse {
    pub patterns: serde_json::Value,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub chart_viewport: Option<ChartViewportDto>,
    pub parse_ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub illustration_data_url: Option<String>,
}

/// Runs the same pattern-recognition vision path as the chat WebSocket (no Nest persist).
#[post("/llm/pattern/recognize")]
pub async fn llm_pattern_recognize(
    body: Json<PatternRecognizeRequest>,
) -> ActixResult<HttpResponse, ApiError> {
    let req = body.into_inner();
    let _ = (req.exchange, req.market_type); // accepted for parity; vision uses symbol/timeframe/viewport
    let candidates: Vec<PatternCandidate> = req
        .finance_candidates
        .unwrap_or_default()
        .into_iter()
        .map(|c| PatternCandidate {
            id: c.id,
            reason: c.reason,
        })
        .collect();
    let chart_viewport = req.chart_viewport.clone();
    let result = invoke_pattern_recognition(PatternInvokeParams {
        screenshot_images: req.screenshot_images,
        screenshot_image_entries: req.screenshot_image_entries,
        symbol: req.symbol.as_deref(),
        timeframe: req.timeframe.as_deref(),
        exchange_id: req.exchange_id,
        chart_viewport: chart_viewport.as_ref(),
        vision_provider: req.vision_provider.as_deref(),
        vision_model: req.vision_model.as_deref(),
        request_pattern_illustration: req.request_pattern_illustration.unwrap_or(false),
        illustration_model: req.illustration_model.as_deref(),
        credentials: req.credentials.as_ref(),
        finance_candidates: &candidates,
    })
    .await?;

    let patterns = result
        .patterns_json
        .get("patterns")
        .cloned()
        .unwrap_or_else(|| serde_json::json!([]));

    Ok(HttpResponse::Ok().json(PatternRecognizeResponse {
        patterns,
        chart_viewport,
        parse_ok: result.parse_ok,
        error: result.error,
        illustration_data_url: result.illustration_data_url,
    }))
}
