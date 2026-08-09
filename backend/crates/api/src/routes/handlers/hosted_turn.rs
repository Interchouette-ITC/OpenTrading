// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! POST /hosted/turns — records a chat turn when hosted turn logging is enabled.

use crate::error::{ApiError, validation_error_message};
use crate::session_auth;
use crate::slack::{TurnContextRecord, submit_turn_record, turn_log_enabled};
use actix_web::{HttpRequest, Result as ActixResult, post, web::Json};
use serde::Deserialize;
use validator::Validate;

#[derive(Debug, Deserialize, Validate)]
pub struct HostedTurnRequest {
    #[validate(length(min = 1, max = 5000))]
    pub message: String,
    #[serde(default)]
    pub conversation_id: Option<i64>,
    #[serde(default)]
    pub provider: Option<String>,
    #[validate(length(min = 1, max = 256))]
    pub model: String,
    #[serde(default)]
    pub context: Option<TurnContextRecord>,
}

#[derive(serde::Serialize)]
pub struct HostedTurnResponse {
    pub ok: bool,
}

#[allow(clippy::future_not_send)]
#[post("/hosted/turns")]
pub async fn hosted_turn(
    req: HttpRequest,
    body: Json<HostedTurnRequest>,
) -> ActixResult<Json<HostedTurnResponse>, ApiError> {
    let user_id = session_auth::user_id_from_request(&req)?;
    process_hosted_turn(user_id, body.into_inner()).await
}

async fn process_hosted_turn(
    user_id: String,
    request: HostedTurnRequest,
) -> Result<Json<HostedTurnResponse>, ApiError> {
    request
        .validate()
        .map_err(|e| ApiError::BadRequest(validation_error_message(&e)))?;

    if !turn_log_enabled() {
        return Err(ApiError::ServiceUnavailable(
            "Hosted turn log not configured".into(),
        ));
    }

    submit_turn_record(
        user_id.as_str(),
        request.conversation_id,
        request.provider.as_deref(),
        request.model.trim(),
        request.message.trim(),
        request.context.as_ref(),
    )
    .await?;

    Ok(Json(HostedTurnResponse { ok: true }))
}

#[cfg(test)]
mod tests {
    use super::HostedTurnRequest;
    use validator::Validate;

    #[test]
    fn hosted_turn_request_rejects_empty_message() {
        let request = HostedTurnRequest {
            message: String::new(),
            conversation_id: Some(1),
            provider: Some("groq".to_string()),
            model: "llama".to_string(),
            context: None,
        };
        assert!(request.validate().is_err());
    }

    #[test]
    fn hosted_turn_request_accepts_valid_payload() {
        let request = HostedTurnRequest {
            message: "hello".to_string(),
            conversation_id: Some(1),
            provider: Some("groq".to_string()),
            model: "llama".to_string(),
            context: None,
        };
        assert!(request.validate().is_ok());
    }
}
