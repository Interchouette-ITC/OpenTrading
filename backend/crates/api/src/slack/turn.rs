// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

use super::client::post_message;
use super::config::load_slack_config;
use super::format::format_turn_record;
use super::types::TurnContextRecord;

/// Posts a hosted turn record.
pub async fn submit_turn_record(
    user_id: &str,
    conversation_id: Option<i64>,
    provider: Option<&str>,
    model: &str,
    message: &str,
    context: Option<&TurnContextRecord>,
) -> Result<(), crate::error::ApiError> {
    let (token, channel) = load_slack_config()?;
    let text = format_turn_record(user_id, conversation_id, provider, model, message, context);
    post_message(&token, &channel, &text).await
}
