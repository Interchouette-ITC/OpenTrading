// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

use super::types::{FeedbackTextInput, TurnContextRecord};

const TURN_RECORD_MAX_CHARS: usize = 3_500;

/// Builds the message body for a feedback submission.
#[must_use]
pub fn format_feedback_text(input: &FeedbackTextInput<'_>) -> String {
    let mut lines = vec![
        format!("Open Trading — {}", input.category.heading()),
        String::new(),
        input.message.trim().to_string(),
        String::new(),
        "---".to_string(),
    ];
    if let Some(n) = input.name.filter(|s| !s.trim().is_empty()) {
        lines.push(format!("Name: {}", n.trim()));
    }
    if let Some(e) = input.email.filter(|s| !s.trim().is_empty()) {
        lines.push(format!("Email: {}", e.trim()));
    }
    if let Some(v) = input.version.filter(|s| !s.trim().is_empty()) {
        lines.push(format!("Version: {v}"));
    }
    if let Some(c) = input.context.filter(|s| !s.trim().is_empty()) {
        lines.push(format!("Context: {c}"));
    }
    if let Some(r) = input.route.filter(|s| !s.trim().is_empty()) {
        lines.push(format!("Route: {r}"));
    }
    lines.join("\n")
}

/// Builds the message body for a hosted turn record.
#[must_use]
pub fn format_turn_record(
    user_id: &str,
    conversation_id: Option<i64>,
    provider: Option<&str>,
    model: &str,
    message: &str,
    context: Option<&TurnContextRecord>,
) -> String {
    let mut lines = vec!["Hosted turn".to_string(), String::new()];
    push_field(&mut lines, "User", user_id);
    if let Some(id) = conversation_id {
        push_field(&mut lines, "Conversation", &id.to_string());
    }
    if let Some(p) = provider.filter(|s| !s.trim().is_empty()) {
        push_field(&mut lines, "Provider", p.trim());
    }
    push_field(&mut lines, "Model", model.trim());
    if let Some(ctx) = context {
        append_turn_context(&mut lines, ctx);
    }
    lines.push(String::new());
    lines.push("---".to_string());
    lines.push(String::new());
    lines.push(truncate_turn_message(message));
    lines.join("\n")
}

fn push_field(lines: &mut Vec<String>, label: &str, value: &str) {
    if !value.is_empty() {
        lines.push(format!("{label}: {value}"));
    }
}

fn append_turn_context(lines: &mut Vec<String>, ctx: &TurnContextRecord) {
    if let Some(sym) = ctx.symbol.as_deref().filter(|s| !s.trim().is_empty()) {
        push_field(lines, "Symbol", sym.trim());
    }
    if let Some(eid) = ctx.exchange_id {
        let exchange = ctx
            .exchange
            .as_deref()
            .filter(|s| !s.trim().is_empty())
            .map_or_else(|| eid.to_string(), |label| format!("{label} ({eid})"));
        push_field(lines, "Exchange", &exchange);
    } else if let Some(ex) = ctx.exchange.as_deref().filter(|s| !s.trim().is_empty()) {
        push_field(lines, "Exchange", ex.trim());
    }
    if let Some(mt) = ctx.market_type.as_deref().filter(|s| !s.trim().is_empty()) {
        push_field(lines, "Market type", mt.trim());
    }
    if let Some(tf) = ctx.timeframe.as_deref().filter(|s| !s.trim().is_empty()) {
        push_field(lines, "Timeframe", tf.trim());
    }
    if let Some(s) = ctx
        .user_sentiment
        .as_deref()
        .filter(|s| !s.trim().is_empty())
    {
        push_field(lines, "Sentiment", s.trim());
    }
    if let Some(count) = ctx.image_count.filter(|c| *c > 0) {
        push_field(lines, "Images", &count.to_string());
    }
    if ctx.request_plan == Some(true) {
        lines.push("Plan: yes".to_string());
    }
    if ctx.request_pattern_reco == Some(true) {
        lines.push("Pattern reco: yes".to_string());
    }
    if ctx.request_pattern_illustration == Some(true) {
        lines.push("Pattern illustration: yes".to_string());
    }
}

fn truncate_turn_message(message: &str) -> String {
    let trimmed = message.trim();
    if trimmed.chars().count() <= TURN_RECORD_MAX_CHARS {
        return trimmed.to_string();
    }
    let truncated: String = trimmed.chars().take(TURN_RECORD_MAX_CHARS).collect();
    format!("{truncated}...(truncated)")
}

#[cfg(test)]
mod tests {
    use super::super::types::{FeedbackCategory, FeedbackTextInput, TurnContextRecord};
    use super::{format_feedback_text, format_turn_record};

    #[test]
    fn format_feedback_text_has_blank_line_before_message() {
        let text = format_feedback_text(&FeedbackTextInput {
            category: FeedbackCategory::Bug,
            message: "hello",
            name: None,
            email: None,
            version: None,
            context: None,
            route: None,
        });
        assert!(text.starts_with("Open Trading — Bug\n\nhello"));
    }

    #[test]
    fn format_feedback_text_includes_category_and_metadata() {
        let text = format_feedback_text(&FeedbackTextInput {
            category: FeedbackCategory::Urgent,
            message: "  Chart froze  ",
            name: Some("Greg"),
            email: Some("greg@example.com"),
            version: Some("1.0.0"),
            context: Some("Electron desktop app"),
            route: Some("#/watchlist"),
        });
        assert!(text.contains("Open Trading — Urgent"));
        assert!(text.contains("Chart froze"));
        assert!(text.contains("Name: Greg"));
        assert!(text.contains("Email: greg@example.com"));
        assert!(text.contains("Version: 1.0.0"));
        assert!(text.contains("Context: Electron desktop app"));
        assert!(text.contains("Route: #/watchlist"));
    }

    #[test]
    fn format_feedback_text_omits_empty_metadata() {
        let text = format_feedback_text(&FeedbackTextInput {
            category: FeedbackCategory::Bug,
            message: "oops",
            name: None,
            email: Some("  "),
            version: None,
            context: None,
            route: None,
        });
        assert!(text.contains("Open Trading — Bug"));
        assert!(!text.contains("Name:"));
        assert!(!text.contains("Email:"));
        assert!(!text.contains("Version:"));
        assert!(!text.contains("Context:"));
        assert!(!text.contains("Route:"));
    }

    #[test]
    fn format_turn_record_includes_metadata() {
        let ctx = TurnContextRecord {
            symbol: Some("BTCUSDT".to_string()),
            exchange_id: Some(1),
            exchange: Some("Binance".to_string()),
            market_type: Some("spot".to_string()),
            timeframe: Some("1D".to_string()),
            user_sentiment: Some("bullish".to_string()),
            image_count: Some(2),
            request_plan: Some(true),
            request_pattern_reco: None,
            request_pattern_illustration: None,
        };
        let text = format_turn_record(
            "user-1",
            Some(42),
            Some("groq"),
            "llama-3",
            "What is the trend?",
            Some(&ctx),
        );
        assert!(text.starts_with("Hosted turn"));
        assert!(text.contains("User: user-1"));
        assert!(text.contains("Conversation: 42"));
        assert!(text.contains("Provider: groq"));
        assert!(text.contains("Model: llama-3"));
        assert!(text.contains("Symbol: BTCUSDT"));
        assert!(text.contains("Exchange: Binance (1)"));
        assert!(text.contains("Timeframe: 1D"));
        assert!(text.contains("Images: 2"));
        assert!(text.contains("Plan: yes"));
        assert!(text.contains("What is the trend?"));
    }

    #[test]
    fn format_turn_record_truncates_long_message() {
        let long = "x".repeat(4_000);
        let text = format_turn_record("u", None, None, "m", &long, None);
        assert!(text.contains("...(truncated)"));
        assert!(text.len() < long.len());
    }
}
