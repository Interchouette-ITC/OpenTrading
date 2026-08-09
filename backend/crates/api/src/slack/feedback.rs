// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

use super::client::{post_message, upload_file};
use super::config::load_slack_config;
use super::format::format_feedback_text;
use super::types::{FeedbackSubmission, FeedbackTextInput};

/// Posts feedback text and optional file attachments.
pub async fn submit_feedback(
    submission: &FeedbackSubmission<'_>,
) -> Result<(), crate::error::ApiError> {
    let (token, channel) = load_slack_config()?;
    let text = format_feedback_text(&FeedbackTextInput {
        category: submission.category,
        message: submission.message,
        name: submission.name,
        email: submission.email,
        version: submission.version,
        context: submission.context,
        route: submission.route,
    });
    post_message(&token, &channel, &text).await?;
    for attachment in submission.attachments {
        tracing::debug!(
            filename = %attachment.filename,
            mime_type = %attachment.mime_type,
            bytes = attachment.bytes.len(),
            "Uploading feedback attachment"
        );
        upload_file(
            &token,
            &channel,
            &attachment.bytes,
            &attachment.filename,
            &attachment.mime_type,
        )
        .await?;
    }
    Ok(())
}
