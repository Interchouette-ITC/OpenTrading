// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Web API client for `chat.postMessage` and external file upload.

mod client;
mod config;
mod feedback;
mod format;
mod turn;
mod types;

pub use config::{log_startup_status, slack_configured, turn_log_enabled};
pub use feedback::submit_feedback;
pub use turn::submit_turn_record;
pub use types::{
    FeedbackAttachmentUpload, FeedbackCategory, FeedbackSubmission, TurnContextRecord,
};
