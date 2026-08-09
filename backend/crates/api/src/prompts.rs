// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Prompt text for LLM interactions (loaded from backend/prompts/*.md, normalized at first access).

use crate::prompt_normalize::normalize_prompt_text;
use std::sync::OnceLock;

const CHAT_SYSTEM_RAW: &str = include_str!("../../../prompts/chat_system_prompt.md");
const FINANCE_ENGINE_SYSTEM_RAW: &str =
    include_str!("../../../prompts/finance_engine_system_prompt.md");
const VISION_SUMMARY_SYSTEM_RAW: &str = include_str!("../../../prompts/vision_summary_prompt.md");
const PATTERN_VISION_RAW: &str = concat!(
    include_str!("../../../prompts/pattern_recognition_vision_prompt.md"),
    "\n\n---\n\n",
    include_str!("../../../prompts/pattern_recognition_definitions.md"),
);
const FINANCE_PATTERN_RECO_USER_SUFFIX_RAW: &str = concat!(
    include_str!("../../../prompts/finance_engine_pattern_reco_suffix.md"),
    "\n\n---\n\n",
    include_str!("../../../prompts/pattern_recognition_id_list.md"),
);

static CHAT_SYSTEM: OnceLock<String> = OnceLock::new();
static FINANCE_ENGINE_SYSTEM: OnceLock<String> = OnceLock::new();
static VISION_SUMMARY_SYSTEM: OnceLock<String> = OnceLock::new();
static PATTERN_RECOGNITION_VISION: OnceLock<String> = OnceLock::new();
static FINANCE_PATTERN_RECO_USER_SUFFIX: OnceLock<String> = OnceLock::new();
static PATTERN_ILLUSTRATION: OnceLock<String> = OnceLock::new();

const PATTERN_ILLUSTRATION_RAW: &str =
    include_str!("../../../prompts/pattern_illustration_prompt.md");

/// System prompt for the chat model (conversation, tools, data-only and `request_plan` rules).
pub fn chat_system_prompt() -> &'static str {
    CHAT_SYSTEM
        .get_or_init(|| normalize_prompt_text(CHAT_SYSTEM_RAW))
        .as_str()
}

/// System prompt for the finance engine LLM (financial analysis from tool results; optional structured plan when requested).
pub fn finance_engine_system_prompt() -> &'static str {
    FINANCE_ENGINE_SYSTEM
        .get_or_init(|| normalize_prompt_text(FINANCE_ENGINE_SYSTEM_RAW))
        .as_str()
}

/// System prompt for the vision LLM (structured text summary from screenshot images).
pub fn vision_summary_system_prompt() -> &'static str {
    VISION_SUMMARY_SYSTEM
        .get_or_init(|| normalize_prompt_text(VISION_SUMMARY_SYSTEM_RAW))
        .as_str()
}

/// System prompt for the pattern-recognition vision LLM (structured pattern JSON from chart screenshots).
pub fn pattern_recognition_vision_prompt() -> &'static str {
    PATTERN_RECOGNITION_VISION
        .get_or_init(|| normalize_prompt_text(PATTERN_VISION_RAW))
        .as_str()
}

/// User-message suffix for the finance model when pattern recognition is requested this turn.
pub fn finance_pattern_reco_user_suffix() -> &'static str {
    FINANCE_PATTERN_RECO_USER_SUFFIX
        .get_or_init(|| normalize_prompt_text(FINANCE_PATTERN_RECO_USER_SUFFIX_RAW))
        .as_str()
}

/// Fixed instructions for pattern chart illustration (image edit prompt prefix).
pub fn pattern_illustration_prompt() -> &'static str {
    PATTERN_ILLUSTRATION
        .get_or_init(|| normalize_prompt_text(PATTERN_ILLUSTRATION_RAW))
        .as_str()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pattern_vision_normalized_shorter_than_raw() {
        let norm = pattern_recognition_vision_prompt();
        assert!(norm.len() < PATTERN_VISION_RAW.len());
    }
}
