// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

use serde::{Deserialize, Serialize};

/// User-selected feedback category.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "swagger-ui", derive(utoipa::ToSchema))]
#[serde(rename_all = "lowercase")]
pub enum FeedbackCategory {
    Idea,
    Bug,
    Urgent,
}

impl FeedbackCategory {
    #[must_use]
    pub const fn heading(self) -> &'static str {
        match self {
            Self::Idea => "Idea",
            Self::Bug => "Bug",
            Self::Urgent => "Urgent",
        }
    }
}

/// Chart and turn flags attached to a hosted turn record.
#[derive(Debug, Default, Deserialize)]
pub struct TurnContextRecord {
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
    pub user_sentiment: Option<String>,
    #[serde(default)]
    pub image_count: Option<u32>,
    #[serde(default)]
    pub request_plan: Option<bool>,
    #[serde(default)]
    pub request_pattern_reco: Option<bool>,
    #[serde(default)]
    pub request_pattern_illustration: Option<bool>,
}

/// Fields used to build the message body for feedback.
pub struct FeedbackTextInput<'a> {
    pub category: FeedbackCategory,
    pub message: &'a str,
    pub name: Option<&'a str>,
    pub email: Option<&'a str>,
    pub version: Option<&'a str>,
    pub context: Option<&'a str>,
    pub route: Option<&'a str>,
}

/// One decoded attachment ready for upload.
#[derive(Debug)]
pub struct FeedbackAttachmentUpload {
    pub filename: String,
    pub mime_type: String,
    pub bytes: Vec<u8>,
}

/// Payload for posting feedback.
pub struct FeedbackSubmission<'a> {
    pub category: FeedbackCategory,
    pub message: &'a str,
    pub name: Option<&'a str>,
    pub email: Option<&'a str>,
    pub version: Option<&'a str>,
    pub context: Option<&'a str>,
    pub route: Option<&'a str>,
    pub attachments: &'a [FeedbackAttachmentUpload],
}

#[derive(Debug, Deserialize)]
pub struct SlackResponseMetadata {
    pub messages: Option<Vec<String>>,
}

#[derive(Debug, Deserialize)]
pub struct SlackApiResponse {
    pub ok: bool,
    pub error: Option<String>,
    pub response_metadata: Option<SlackResponseMetadata>,
}

#[derive(Serialize)]
pub struct ChatPostMessageRequest<'a> {
    pub channel: &'a str,
    pub text: &'a str,
}

#[derive(Serialize)]
pub struct CompleteUploadFileRef {
    pub id: String,
    pub title: String,
}

#[derive(Serialize)]
pub struct CompleteUploadExternalRequest<'a> {
    pub files: Vec<CompleteUploadFileRef>,
    pub channel_id: &'a str,
}

#[derive(Debug, Deserialize)]
pub struct GetUploadUrlExternalResponse {
    pub ok: bool,
    pub error: Option<String>,
    pub upload_url: Option<String>,
    pub file_id: Option<String>,
    pub response_metadata: Option<SlackResponseMetadata>,
}
