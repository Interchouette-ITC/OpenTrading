// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

use crate::error::ApiError;

use super::types::{
    ChatPostMessageRequest, CompleteUploadExternalRequest, CompleteUploadFileRef,
    GetUploadUrlExternalResponse, SlackApiResponse, SlackResponseMetadata,
};

const CHAT_POST_MESSAGE_URL: &str = "https://slack.com/api/chat.postMessage";
const FILES_GET_UPLOAD_URL: &str = "https://slack.com/api/files.getUploadURLExternal";
const FILES_COMPLETE_UPLOAD_URL: &str = "https://slack.com/api/files.completeUploadExternal";

/// Posts a text message to the configured channel.
pub async fn post_message(token: &str, channel: &str, text: &str) -> Result<(), ApiError> {
    let client = reqwest::Client::new();
    let body = ChatPostMessageRequest { channel, text };
    let response = client
        .post(CHAT_POST_MESSAGE_URL)
        .bearer_auth(token)
        .json(&body)
        .send()
        .await
        .map_err(|e| slack_transport_error("chat.postMessage", &e))?;

    parse_slack_response("chat.postMessage", response).await
}

/// Uploads one image file via the external upload API.
pub async fn upload_file(
    token: &str,
    channel: &str,
    bytes: &[u8],
    filename: &str,
    mime_type: &str,
) -> Result<(), ApiError> {
    if bytes.is_empty() {
        return Err(ApiError::BadRequest("Attachment is empty".into()));
    }
    let safe_filename = sanitize_slack_filename(filename, mime_type)?;
    let client = reqwest::Client::new();
    let (upload_url, file_id) =
        get_upload_url_external(&client, token, &safe_filename, bytes.len()).await?;
    post_bytes_to_upload_url(&client, &upload_url, bytes).await?;
    complete_upload_external(&client, token, channel, &file_id, &safe_filename).await
}

async fn get_upload_url_external(
    client: &reqwest::Client,
    token: &str,
    filename: &str,
    length: usize,
) -> Result<(String, String), ApiError> {
    let body = slack_urlencoded_form(&[("filename", filename), ("length", &length.to_string())]);
    let response = client
        .post(FILES_GET_UPLOAD_URL)
        .bearer_auth(token)
        .header(
            "Content-Type",
            "application/x-www-form-urlencoded; charset=utf-8",
        )
        .body(body)
        .send()
        .await
        .map_err(|e| slack_transport_error("files.getUploadURLExternal", &e))?;

    let status = response.status();
    let body: GetUploadUrlExternalResponse = response
        .json()
        .await
        .map_err(|e| slack_transport_error("files.getUploadURLExternal", &e))?;

    if body.ok {
        let upload_url = body
            .upload_url
            .ok_or_else(|| ApiError::BadGateway("Slack upload URL missing from response".into()))?;
        let file_id = body
            .file_id
            .ok_or_else(|| ApiError::BadGateway("Slack file id missing from response".into()))?;
        return Ok((upload_url, file_id));
    }

    log_slack_response_metadata(body.response_metadata.as_ref());
    let slack_error = body.error.unwrap_or_else(|| "unknown_error".into());
    tracing::warn!(
        slack_method = "files.getUploadURLExternal",
        http_status = %status,
        slack_error = %slack_error,
        filename = %filename,
        length = length,
        "Slack API returned ok=false"
    );
    Err(feedback_slack_api_error(&slack_error))
}

async fn post_bytes_to_upload_url(
    client: &reqwest::Client,
    upload_url: &str,
    bytes: &[u8],
) -> Result<(), ApiError> {
    let response = client
        .post(upload_url)
        .header("Content-Type", "application/octet-stream")
        .body(bytes.to_vec())
        .send()
        .await
        .map_err(|e| slack_transport_error("files.upload_external", &e))?;

    if response.status().is_success() {
        return Ok(());
    }

    tracing::warn!(
        http_status = %response.status(),
        "Slack external upload URL returned non-success"
    );
    Err(ApiError::BadGateway(
        "Failed to upload feedback attachment to Slack.".into(),
    ))
}

async fn complete_upload_external(
    client: &reqwest::Client,
    token: &str,
    channel: &str,
    file_id: &str,
    filename: &str,
) -> Result<(), ApiError> {
    let body = CompleteUploadExternalRequest {
        files: vec![CompleteUploadFileRef {
            id: file_id.to_string(),
            title: filename.to_string(),
        }],
        channel_id: channel,
    };
    let response = client
        .post(FILES_COMPLETE_UPLOAD_URL)
        .bearer_auth(token)
        .json(&body)
        .send()
        .await
        .map_err(|e| slack_transport_error("files.completeUploadExternal", &e))?;

    parse_slack_response("files.completeUploadExternal", response).await
}

fn slack_transport_error(method: &str, err: &reqwest::Error) -> ApiError {
    tracing::warn!(slack_method = method, error = %err, "Slack HTTP request failed");
    ApiError::BadGateway("Failed to send feedback".into())
}

async fn parse_slack_response(method: &str, response: reqwest::Response) -> Result<(), ApiError> {
    let status = response.status();
    let body: SlackApiResponse = response
        .json()
        .await
        .map_err(|e| slack_transport_error(method, &e))?;

    if body.ok {
        return Ok(());
    }

    let slack_error = body.error.unwrap_or_else(|| "unknown_error".into());
    log_slack_response_metadata(body.response_metadata.as_ref());
    tracing::warn!(
        slack_method = method,
        http_status = %status,
        slack_error = %slack_error,
        "Slack API returned ok=false"
    );
    Err(feedback_slack_api_error(&slack_error))
}

fn feedback_slack_api_error(slack_error: &str) -> ApiError {
    let message = match slack_error {
        "missing_scope" => {
            "Slack bot is missing a required permission (chat:write; files:write if attaching images). \
             Add scopes in the Slack app settings, reinstall to the workspace, and update SLACK_BOT_TOKEN."
        }
        "not_in_channel" => {
            "Slack bot is not in the feedback channel. Invite the bot to the channel and try again."
        }
        "channel_not_found" => "Slack channel not found. Check SLACK_OPENTRADING_CHANNEL_ID.",
        "invalid_auth" | "account_inactive" | "token_revoked" => {
            "Slack bot token is invalid or revoked. Update SLACK_BOT_TOKEN."
        }
        "invalid_arguments" => {
            "Slack rejected the attachment (check filename and that each image is 3 MB or smaller)."
        }
        other => {
            tracing::warn!(slack_error = other, "Unhandled Slack API error code");
            "Failed to send feedback (Slack rejected the request)."
        }
    };
    ApiError::BadGateway(message.into())
}

fn slack_urlencoded_form(pairs: &[(&str, &str)]) -> String {
    pairs
        .iter()
        .map(|(key, value)| {
            format!(
                "{}={}",
                urlencoding::encode(key),
                urlencoding::encode(value)
            )
        })
        .collect::<Vec<_>>()
        .join("&")
}

fn log_slack_response_metadata(metadata: Option<&SlackResponseMetadata>) {
    let Some(metadata) = metadata else {
        return;
    };
    if let Some(messages) = &metadata.messages {
        tracing::warn!(?messages, "Slack response metadata");
    }
}

fn sanitize_slack_filename(raw: &str, mime_type: &str) -> Result<String, ApiError> {
    let normalized = raw.trim().replace('\\', "/");
    let basename = std::path::Path::new(&normalized)
        .file_name()
        .and_then(|name| name.to_str())
        .map(str::trim)
        .filter(|name| !name.is_empty())
        .ok_or_else(|| ApiError::BadRequest("Attachment filename is required".into()))?;

    let mut safe = String::with_capacity(basename.len());
    for ch in basename.chars() {
        if ch.is_ascii_alphanumeric() || matches!(ch, '.' | '-' | '_') {
            safe.push(ch);
        } else {
            safe.push('_');
        }
    }

    let safe = safe.trim_matches(['_', '.']);
    let filename = if safe.is_empty() {
        format!("attachment.{}", extension_for_mime(mime_type))
    } else if safe.contains('.') {
        safe.to_string()
    } else {
        format!("{safe}.{}", extension_for_mime(mime_type))
    };

    if filename.len() > 200 {
        return Err(ApiError::BadRequest(
            "Attachment filename is too long".into(),
        ));
    }

    Ok(filename)
}

fn extension_for_mime(mime_type: &str) -> &'static str {
    match mime_type {
        "image/jpeg" => "jpg",
        "image/gif" => "gif",
        _ => "png",
    }
}

#[cfg(test)]
mod tests {
    use super::sanitize_slack_filename;

    #[test]
    fn sanitize_slack_filename_uses_basename() {
        assert_eq!(
            sanitize_slack_filename("/tmp/screenshots/bug.png", "image/png").unwrap(),
            "bug.png"
        );
        assert_eq!(
            sanitize_slack_filename("C:\\Users\\me\\shot.jpg", "image/jpeg").unwrap(),
            "shot.jpg"
        );
    }

    #[test]
    fn sanitize_slack_filename_normalizes_unicode_and_spaces() {
        assert_eq!(
            sanitize_slack_filename("Capture d'écran 2026.png", "image/png").unwrap(),
            "Capture_d__cran_2026.png"
        );
    }

    #[test]
    fn sanitize_slack_filename_adds_extension_from_mime() {
        assert_eq!(
            sanitize_slack_filename("screenshot", "image/jpeg").unwrap(),
            "screenshot.jpg"
        );
    }

    #[test]
    fn sanitize_slack_filename_rejects_empty() {
        assert!(sanitize_slack_filename("", "image/png").is_err());
        assert!(sanitize_slack_filename("   ", "image/png").is_err());
    }
}
