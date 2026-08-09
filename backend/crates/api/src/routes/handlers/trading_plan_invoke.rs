// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! HTTP trading-plan invoke for MCP and other non-WS clients (`request_plan` path).

use actix_web::{HttpResponse, post, web::Json};
use serde::{Deserialize, Serialize};

use crate::error::ApiError;
use crate::routes::handlers::llm::{LlmRequestCredentials, PrecomputeConfigDto};
use crate::routes::handlers::llm_stream::{TradingPlanInvokeParams, invoke_trading_plan};

type ActixResult<T, E> = Result<T, E>;

/// Request body for `POST /llm/trading-plan` (www AI chat `request_plan` context).
#[derive(Deserialize)]
pub struct TradingPlanInvokeRequest {
    pub symbol: String,
    pub timeframe: String,
    pub exchange_id: u64,
    #[serde(default)]
    pub market_type: Option<String>,
    #[serde(default)]
    pub message: Option<String>,
    #[serde(default)]
    pub user_sentiment: Option<String>,
    #[serde(default)]
    pub finance_provider: Option<String>,
    #[serde(default)]
    pub finance_model: Option<String>,
    #[serde(default)]
    pub chat_provider: Option<String>,
    #[serde(default)]
    pub chat_model: Option<String>,
    #[serde(default)]
    pub credentials: Option<LlmRequestCredentials>,
    #[serde(default)]
    pub precompute_config: Option<PrecomputeConfigDto>,
}

/// Response: finance analysis, structured plan, chat digest.
#[derive(Serialize)]
pub struct TradingPlanInvokeResponse {
    pub analysis: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub plan: Option<serde_json::Value>,
    pub chat: String,
}

/// Runs the same `request_plan` finance+chat path as www AI chat (no Nest persist).
#[post("/llm/trading-plan")]
pub async fn llm_trading_plan(
    body: Json<TradingPlanInvokeRequest>,
) -> ActixResult<HttpResponse, ApiError> {
    let req = body.into_inner();
    let result = invoke_trading_plan(TradingPlanInvokeParams {
        symbol: &req.symbol,
        timeframe: &req.timeframe,
        exchange_id: req.exchange_id,
        market_type: req.market_type.as_deref(),
        message: req.message.as_deref(),
        user_sentiment: req.user_sentiment.as_deref(),
        finance_provider: req.finance_provider.as_deref(),
        finance_model: req.finance_model.as_deref(),
        chat_provider: req.chat_provider.as_deref(),
        chat_model: req.chat_model.as_deref(),
        credentials: req.credentials.as_ref(),
        precompute_config: req.precompute_config.as_ref(),
    })
    .await?;

    let plan = result
        .plan
        .map(|p| serde_json::to_value(p).unwrap_or(serde_json::Value::Null));

    Ok(HttpResponse::Ok().json(TradingPlanInvokeResponse {
        analysis: result.analysis,
        plan,
        chat: result.chat,
    }))
}
