// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

use crate::error::ApiError;

const SLACK_BOT_TOKEN_ENV: &str = "SLACK_BOT_TOKEN";
const SLACK_CHANNEL_ENV: &str = "SLACK_OPENTRADING_CHANNEL_ID";
const HOSTED_TURN_LOG_ENABLED_ENV: &str = "HOSTED_TURN_LOG_ENABLED";

/// Returns true when both bot-token and channel env vars are set and non-empty.
#[must_use]
pub fn slack_configured() -> bool {
    env_non_empty(SLACK_BOT_TOKEN_ENV) && env_non_empty(SLACK_CHANNEL_ENV)
}

/// Returns true when hosted turn logging is enabled and feedback delivery is configured.
#[must_use]
pub fn turn_log_enabled() -> bool {
    std::env::var(HOSTED_TURN_LOG_ENABLED_ENV).is_ok_and(|v| v.eq_ignore_ascii_case("true"))
        && slack_configured()
}

/// Logs feedback and hosted turn log configuration at startup.
pub fn log_startup_status() {
    if slack_configured() {
        tracing::info!("Slack feedback endpoint enabled");
    } else {
        tracing::info!(
            "Slack feedback not configured (SLACK_BOT_TOKEN / SLACK_OPENTRADING_CHANNEL_ID)"
        );
    }
    if turn_log_enabled() {
        tracing::info!("Hosted turn log enabled");
    }
}

/// Loads bot token and target channel id from environment.
pub fn load_slack_config() -> Result<(String, String), ApiError> {
    let token = env_required(SLACK_BOT_TOKEN_ENV)?;
    let channel = env_required(SLACK_CHANNEL_ENV)?;
    Ok((token, channel))
}

fn env_non_empty(key: &str) -> bool {
    std::env::var(key).is_ok_and(|value| !value.trim().is_empty())
}

fn env_required(key: &str) -> Result<String, ApiError> {
    std::env::var(key)
        .ok()
        .filter(|value| !value.trim().is_empty())
        .ok_or_else(|| ApiError::ServiceUnavailable("Feedback not configured".into()))
}

#[cfg(test)]
mod tests {
    use super::turn_log_enabled;

    #[test]
    fn turn_log_enabled_false_without_env() {
        let previous = std::env::var("HOSTED_TURN_LOG_ENABLED").ok();
        // SAFETY: test-only env mutation; this test does not read the env concurrently.
        unsafe { std::env::remove_var("HOSTED_TURN_LOG_ENABLED") };
        assert!(!turn_log_enabled());
        restore_env("HOSTED_TURN_LOG_ENABLED", previous);
    }

    fn restore_env(key: &str, value: Option<String>) {
        // SAFETY: test-only env mutation; this test does not read the env concurrently.
        unsafe {
            match value {
                Some(v) => std::env::set_var(key, v),
                None => std::env::remove_var(key),
            }
        }
    }
}
