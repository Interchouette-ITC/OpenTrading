// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Feedback handler: request validation, attachment decoding, and submission.

use crate::error::{ApiError, validation_error_message};
use crate::slack::{
    FeedbackAttachmentUpload, FeedbackCategory, FeedbackSubmission, slack_configured,
    submit_feedback,
};
use actix_web::{Result as ActixResult, post, web::Json};
use base64::Engine;
use serde::Deserialize;
use validator::{Validate, ValidateEmail};

#[cfg(feature = "swagger-ui")]
use utoipa::ToSchema;

const MAX_ATTACHMENTS: usize = 2;
const MAX_ATTACHMENT_BYTES: usize = 3 * 1024 * 1024;
const ALLOWED_MIME_TYPES: &[&str] = &["image/png", "image/jpeg", "image/gif"];

#[derive(Debug, Deserialize, Validate)]
#[cfg_attr(feature = "swagger-ui", derive(ToSchema))]
pub struct FeedbackRequest {
    pub category: FeedbackCategory,
    #[validate(length(min = 1, max = 5000))]
    pub message: String,
    #[serde(default)]
    pub context: Option<String>,
    #[serde(default)]
    pub route: Option<String>,
    #[serde(default)]
    pub version: Option<String>,
    #[serde(default)]
    #[validate(length(max = 120))]
    pub name: Option<String>,
    #[serde(default)]
    #[validate(length(max = 320))]
    pub email: Option<String>,
    #[serde(default)]
    pub attachments: Vec<FeedbackAttachmentRequest>,
}

#[derive(Debug, Deserialize, Validate)]
#[cfg_attr(feature = "swagger-ui", derive(ToSchema))]
pub struct FeedbackAttachmentRequest {
    #[validate(length(min = 1, max = 255))]
    pub filename: String,
    #[validate(length(min = 1, max = 64))]
    pub mime_type: String,
    #[validate(length(min = 1))]
    pub data_base64: String,
}

#[derive(serde::Serialize)]
#[cfg_attr(feature = "swagger-ui", derive(ToSchema))]
pub struct FeedbackResponse {
    pub ok: bool,
}

/// Validates the request, checks outbound delivery configuration, and decodes attachments.
fn prepare_submission(
    request: &FeedbackRequest,
) -> Result<Vec<FeedbackAttachmentUpload>, ApiError> {
    request
        .validate()
        .map_err(|e| ApiError::BadRequest(validation_error_message(&e)))?;

    if request.attachments.len() > MAX_ATTACHMENTS {
        return Err(ApiError::BadRequest(format!(
            "At most {MAX_ATTACHMENTS} attachments allowed"
        )));
    }

    validate_contact_email(request.email.as_deref())?;

    if !slack_configured() {
        return Err(ApiError::ServiceUnavailable(
            "Feedback not configured".into(),
        ));
    }

    decode_attachments(&request.attachments)
}

fn validate_contact_email(email: Option<&str>) -> Result<(), ApiError> {
    let Some(raw) = email else {
        return Ok(());
    };
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(());
    }
    if trimmed.validate_email() {
        Ok(())
    } else {
        Err(ApiError::BadRequest("Invalid email address".into()))
    }
}

/// Decodes and size-checks base64 attachment payloads.
fn decode_attachments(
    attachments: &[FeedbackAttachmentRequest],
) -> Result<Vec<FeedbackAttachmentUpload>, ApiError> {
    let mut decoded = Vec::with_capacity(attachments.len());

    for attachment in attachments {
        if !ALLOWED_MIME_TYPES.contains(&attachment.mime_type.as_str()) {
            return Err(ApiError::BadRequest(
                "Attachment mime_type must be image/png, image/jpeg, or image/gif".into(),
            ));
        }

        let bytes = base64::engine::general_purpose::STANDARD
            .decode(attachment.data_base64.as_bytes())
            .map_err(|e| ApiError::BadRequest(format!("Invalid attachment base64: {e}")))?;

        if bytes.is_empty() {
            return Err(ApiError::BadRequest("Attachment payload is empty".into()));
        }

        if bytes.len() > MAX_ATTACHMENT_BYTES {
            return Err(ApiError::BadRequest(
                "Each attachment must be 3 MB or smaller".into(),
            ));
        }

        decoded.push(FeedbackAttachmentUpload {
            filename: attachment.filename.clone(),
            mime_type: attachment.mime_type.clone(),
            bytes,
        });
    }

    Ok(decoded)
}

#[cfg_attr(
    feature = "swagger-ui",
    utoipa::path(
        post,
        path = "/feedback",
        tag = "Feedback",
        summary = "Submit user feedback",
        description = "Posts feedback to Slack when SLACK_BOT_TOKEN and SLACK_OPENTRADING_CHANNEL_ID are configured.",
        request_body = FeedbackRequest,
        responses(
            (status = 200, description = "Feedback accepted", body = FeedbackResponse),
            (status = 400, description = "Invalid request body"),
            (status = 503, description = "Slack feedback not configured"),
            (status = 502, description = "Slack API error"),
        )
    )
)]
#[post("/feedback")]
pub async fn feedback(
    body: Json<FeedbackRequest>,
) -> ActixResult<Json<FeedbackResponse>, ApiError> {
    let request = body.into_inner();
    let attachments = prepare_submission(&request)?;

    let submission = FeedbackSubmission {
        category: request.category,
        message: &request.message,
        name: request.name.as_deref(),
        email: request.email.as_deref(),
        version: request.version.as_deref(),
        context: request.context.as_deref(),
        route: request.route.as_deref(),
        attachments: &attachments,
    };
    submit_feedback(&submission).await?;

    Ok(Json(FeedbackResponse { ok: true }))
}

#[cfg(test)]
mod tests {
    use super::{
        ALLOWED_MIME_TYPES, FeedbackAttachmentRequest, FeedbackRequest, MAX_ATTACHMENT_BYTES,
        MAX_ATTACHMENTS, decode_attachments, prepare_submission,
    };
    use crate::error::ApiError;
    use crate::slack::FeedbackCategory;
    use base64::Engine;
    use validator::Validate;

    fn sample_request(message: &str) -> FeedbackRequest {
        FeedbackRequest {
            category: FeedbackCategory::Bug,
            message: message.to_string(),
            context: None,
            route: None,
            version: None,
            name: None,
            email: None,
            attachments: vec![],
        }
    }

    fn png_attachment_payload() -> String {
        base64::engine::general_purpose::STANDARD.encode([0x89, 0x50, 0x4E, 0x47])
    }

    #[test]
    fn feedback_request_rejects_empty_message() {
        let req = sample_request("");
        assert!(req.validate().is_err());
    }

    #[test]
    fn feedback_request_rejects_message_over_limit() {
        let req = sample_request(&"x".repeat(5001));
        assert!(req.validate().is_err());
    }

    #[test]
    fn feedback_request_rejects_invalid_email() {
        let mut req = sample_request("hello");
        req.email = Some("not-an-email".into());
        let err = prepare_submission(&req).unwrap_err();
        assert!(matches!(err, ApiError::BadRequest(msg) if msg.contains("email")));
    }

    #[test]
    fn decode_attachments_rejects_unsupported_mime() {
        let attachments = vec![FeedbackAttachmentRequest {
            filename: "shot.webp".into(),
            mime_type: "image/webp".into(),
            data_base64: png_attachment_payload(),
        }];
        let err = decode_attachments(&attachments).unwrap_err();
        assert!(matches!(err, ApiError::BadRequest(_)));
    }

    #[test]
    fn decode_attachments_rejects_invalid_base64() {
        let attachments = vec![FeedbackAttachmentRequest {
            filename: "shot.png".into(),
            mime_type: "image/png".into(),
            data_base64: "%%%".into(),
        }];
        let err = decode_attachments(&attachments).unwrap_err();
        assert!(matches!(err, ApiError::BadRequest(msg) if msg.contains("base64")));
    }

    #[test]
    fn decode_attachments_rejects_oversized_payload() {
        let oversized = vec![0_u8; MAX_ATTACHMENT_BYTES + 1];
        let attachments = vec![FeedbackAttachmentRequest {
            filename: "big.png".into(),
            mime_type: "image/png".into(),
            data_base64: base64::engine::general_purpose::STANDARD.encode(oversized),
        }];
        let err = decode_attachments(&attachments).unwrap_err();
        assert!(matches!(err, ApiError::BadRequest(msg) if msg.contains("3 MB")));
    }

    #[test]
    fn decode_attachments_accepts_png_jpeg_gif() {
        for mime in ALLOWED_MIME_TYPES {
            let attachments = vec![FeedbackAttachmentRequest {
                filename: "file.bin".into(),
                mime_type: (*mime).into(),
                data_base64: png_attachment_payload(),
            }];
            let decoded = decode_attachments(&attachments).expect(mime);
            assert_eq!(decoded.len(), 1);
            assert_eq!(decoded[0].mime_type, *mime);
        }
    }

    #[test]
    fn prepare_submission_rejects_too_many_attachments() {
        let mut req = sample_request("hello");
        req.attachments = (0..=MAX_ATTACHMENTS)
            .map(|i| FeedbackAttachmentRequest {
                filename: format!("file{i}.png"),
                mime_type: "image/png".into(),
                data_base64: png_attachment_payload(),
            })
            .collect();

        let err = prepare_submission(&req).unwrap_err();
        assert!(matches!(err, ApiError::BadRequest(msg) if msg.contains("At most")));
    }

    #[test]
    fn prepare_submission_returns_503_when_slack_not_configured() {
        let previous_token = std::env::var("SLACK_BOT_TOKEN").ok();
        let previous_channel = std::env::var("SLACK_OPENTRADING_CHANNEL_ID").ok();
        clear_slack_env();

        let err = prepare_submission(&sample_request("hello")).unwrap_err();
        assert!(matches!(err, ApiError::ServiceUnavailable(_)));

        restore_env("SLACK_BOT_TOKEN", previous_token);
        restore_env("SLACK_OPENTRADING_CHANNEL_ID", previous_channel);
    }

    fn clear_slack_env() {
        // SAFETY: test-only env mutation; these tests do not read the env concurrently.
        unsafe {
            std::env::remove_var("SLACK_BOT_TOKEN");
            std::env::remove_var("SLACK_OPENTRADING_CHANNEL_ID");
        }
    }

    fn restore_env(key: &str, value: Option<String>) {
        // SAFETY: test-only env mutation; these tests do not read the env concurrently.
        unsafe {
            if let Some(value) = value {
                std::env::set_var(key, value);
            } else {
                std::env::remove_var(key);
            }
        }
    }

    mod http {
        use super::{clear_slack_env, restore_env};
        use crate::routes;
        use actix_web::{App, test};

        #[actix_web::test]
        async fn post_feedback_empty_body_returns_400() {
            let app = test::init_service(App::new().configure(routes::configure_routes)).await;
            let req = test::TestRequest::post()
                .uri("/feedback")
                .set_json(serde_json::json!({}))
                .to_request();
            let resp = test::call_service(&app, req).await;
            assert_eq!(resp.status(), 400);
        }

        #[actix_web::test]
        async fn post_feedback_valid_body_without_slack_returns_503() {
            let previous_token = std::env::var("SLACK_BOT_TOKEN").ok();
            let previous_channel = std::env::var("SLACK_OPENTRADING_CHANNEL_ID").ok();
            clear_slack_env();

            let app = test::init_service(App::new().configure(routes::configure_routes)).await;
            let req = test::TestRequest::post()
                .uri("/feedback")
                .set_json(serde_json::json!({
                    "category": "bug",
                    "message": "Chart froze"
                }))
                .to_request();
            let resp = test::call_service(&app, req).await;
            assert_eq!(resp.status(), 503);

            restore_env("SLACK_BOT_TOKEN", previous_token);
            restore_env("SLACK_OPENTRADING_CHANNEL_ID", previous_channel);
        }
    }
}
