// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Alerts CRUD tools: Nest `/api/alerts` (same store as www for a shared session).

use rmcp::model::{CallToolResult, ContentBlock, ErrorCode, ErrorData as McpError};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use serde_json::{Value as JsonValue, json};

use crate::clients::NestClient;

fn json_text_result(value: &JsonValue) -> Result<CallToolResult, McpError> {
    Ok(CallToolResult::success(vec![ContentBlock::text(
        serde_json::to_string(value)
            .map_err(|e| McpError::new(ErrorCode(-32603), e.to_string(), None))?,
    )]))
}

fn nest_id(id: &str) -> Result<&str, McpError> {
    let t = id.trim();
    if t.is_empty() || t.contains('/') || t.contains('?') {
        return Err(McpError::new(
            ErrorCode(-32602),
            "id must be a non-empty path segment (no / or ?)",
            None,
        ));
    }
    Ok(t)
}

/// Fills `id` / timestamps when missing (www generates these client-side).
fn prepare_alert_definition(mut alert: JsonValue) -> Result<JsonValue, McpError> {
    let obj = alert
        .as_object_mut()
        .ok_or_else(|| McpError::new(ErrorCode(-32602), "alert must be a JSON object", None))?;
    if obj
        .get("id")
        .and_then(|v| v.as_str())
        .is_none_or(str::is_empty)
    {
        obj.insert("id".into(), json!(uuid::Uuid::new_v4().to_string()));
    }
    let now = chrono_like_utc_now();
    if obj
        .get("createdAt")
        .and_then(|v| v.as_str())
        .is_none_or(str::is_empty)
    {
        obj.insert("createdAt".into(), JsonValue::String(now.clone()));
    }
    if obj
        .get("updatedAt")
        .and_then(|v| v.as_str())
        .is_none_or(str::is_empty)
    {
        obj.insert("updatedAt".into(), JsonValue::String(now));
    }
    Ok(alert)
}

fn chrono_like_utc_now() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};
    let dur = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    let secs = dur.as_secs();
    let millis = u64::from(dur.subsec_millis());
    let days = secs / 86_400;
    let day_secs = secs % 86_400;
    let hour = day_secs / 3600;
    let min = (day_secs % 3600) / 60;
    let sec = day_secs % 60;
    let (y, m, d) = civil_from_days(i64::try_from(days).unwrap_or(0));
    format!("{y:04}-{m:02}-{d:02}T{hour:02}:{min:02}:{sec:02}.{millis:03}Z")
}

/// Days since Unix epoch → (year, month, day).
#[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
const fn civil_from_days(z: i64) -> (i32, u32, u32) {
    let z = z + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = if m <= 2 { y + 1 } else { y };
    (y as i32, m as u32, d as u32)
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct AlertsGetStoreParams {}

/// GET `/api/alerts` — preferences, groups, alerts, history.
pub async fn alerts_get_store(
    _params: AlertsGetStoreParams,
    nest: &NestClient,
) -> Result<CallToolResult, McpError> {
    let value = nest
        .request_json(reqwest::Method::GET, "/api/alerts", None)
        .await?;
    json_text_result(&value)
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct AlertsUpdatePreferencesParams {
    #[serde(default)]
    pub global_mute: Option<bool>,
    #[serde(default)]
    pub global_volume: Option<f64>,
    #[serde(default)]
    pub pause_when_hidden: Option<bool>,
}

/// PATCH `/api/alerts/preferences`.
pub async fn alerts_update_preferences(
    params: AlertsUpdatePreferencesParams,
    nest: &NestClient,
) -> Result<CallToolResult, McpError> {
    let mut body = serde_json::Map::new();
    if let Some(v) = params.global_mute {
        body.insert("globalMute".into(), json!(v));
    }
    if let Some(v) = params.global_volume {
        body.insert("globalVolume".into(), json!(v));
    }
    if let Some(v) = params.pause_when_hidden {
        body.insert("pauseWhenHidden".into(), json!(v));
    }
    if body.is_empty() {
        return Err(McpError::new(
            ErrorCode(-32602),
            "provide at least one of global_mute, global_volume, pause_when_hidden",
            None,
        ));
    }
    let value = nest
        .request_json(
            reqwest::Method::PATCH,
            "/api/alerts/preferences",
            Some(&JsonValue::Object(body)),
        )
        .await?;
    json_text_result(&value)
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct AlertsCreateGroupParams {
    pub name: String,
    #[schemars(description = "Color index 0..=4")]
    pub color_index: u8,
    #[serde(default)]
    pub id: Option<String>,
}

/// POST `/api/alerts/groups`.
pub async fn alerts_create_group(
    params: AlertsCreateGroupParams,
    nest: &NestClient,
) -> Result<CallToolResult, McpError> {
    let mut body = json!({
        "name": params.name,
        "colorIndex": params.color_index,
    });
    if let Some(id) = params.id.filter(|s| !s.trim().is_empty()) {
        body["id"] = json!(id);
    }
    let value = nest
        .request_json(reqwest::Method::POST, "/api/alerts/groups", Some(&body))
        .await?;
    json_text_result(&value)
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct AlertsRenameGroupParams {
    pub id: String,
    pub name: String,
}

/// PATCH `/api/alerts/groups/:id`.
pub async fn alerts_rename_group(
    params: AlertsRenameGroupParams,
    nest: &NestClient,
) -> Result<CallToolResult, McpError> {
    let id = nest_id(&params.id)?;
    let body = json!({ "name": params.name });
    let path = format!("/api/alerts/groups/{id}");
    let value = nest
        .request_json(reqwest::Method::PATCH, &path, Some(&body))
        .await?;
    json_text_result(&value)
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct AlertsDeleteGroupParams {
    pub id: String,
}

/// DELETE `/api/alerts/groups/:id`.
pub async fn alerts_delete_group(
    params: AlertsDeleteGroupParams,
    nest: &NestClient,
) -> Result<CallToolResult, McpError> {
    let id = nest_id(&params.id)?;
    let path = format!("/api/alerts/groups/{id}");
    let value = nest
        .request_json(reqwest::Method::DELETE, &path, None)
        .await?;
    json_text_result(&value)
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct AlertsSetGroupEnabledParams {
    pub id: String,
    pub enabled: bool,
}

/// PATCH `/api/alerts/groups/:id/enabled`.
pub async fn alerts_set_group_enabled(
    params: AlertsSetGroupEnabledParams,
    nest: &NestClient,
) -> Result<CallToolResult, McpError> {
    let id = nest_id(&params.id)?;
    let body = json!({ "enabled": params.enabled });
    let path = format!("/api/alerts/groups/{id}/enabled");
    let value = nest
        .request_json(reqwest::Method::PATCH, &path, Some(&body))
        .await?;
    json_text_result(&value)
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct AlertsCreateParams {
    #[schemars(
        description = "Full AlertDefinition JSON (kind candle_sound|condition). id/createdAt/updatedAt filled if omitted."
    )]
    pub alert: JsonValue,
}

/// POST `/api/alerts`.
pub async fn alerts_create(
    params: AlertsCreateParams,
    nest: &NestClient,
) -> Result<CallToolResult, McpError> {
    let body = prepare_alert_definition(params.alert)?;
    let value = nest
        .request_json(reqwest::Method::POST, "/api/alerts", Some(&body))
        .await?;
    json_text_result(&value)
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct AlertsUpsertParams {
    pub id: String,
    #[schemars(description = "Full AlertDefinition JSON; alert.id must equal id.")]
    pub alert: JsonValue,
}

/// PUT `/api/alerts/:id`.
pub async fn alerts_upsert(
    params: AlertsUpsertParams,
    nest: &NestClient,
) -> Result<CallToolResult, McpError> {
    let id = nest_id(&params.id)?;
    let mut body = prepare_alert_definition(params.alert)?;
    body["id"] = json!(id);
    let path = format!("/api/alerts/{id}");
    let value = nest
        .request_json(reqwest::Method::PUT, &path, Some(&body))
        .await?;
    json_text_result(&value)
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct AlertsPatchParams {
    pub id: String,
    #[serde(default)]
    pub enabled: Option<bool>,
    #[serde(default)]
    pub group_id: Option<String>,
    /// When true, clears group assignment (`groupId: null`).
    #[serde(default)]
    pub clear_group: Option<bool>,
}

/// PATCH `/api/alerts/:id` (enabled and/or groupId).
pub async fn alerts_patch(
    params: AlertsPatchParams,
    nest: &NestClient,
) -> Result<CallToolResult, McpError> {
    let id = nest_id(&params.id)?;
    let mut body = serde_json::Map::new();
    if let Some(v) = params.enabled {
        body.insert("enabled".into(), json!(v));
    }
    if params.clear_group.unwrap_or(false) {
        body.insert("groupId".into(), JsonValue::Null);
    } else if let Some(gid) = params.group_id {
        body.insert("groupId".into(), json!(gid));
    }
    if body.is_empty() {
        return Err(McpError::new(
            ErrorCode(-32602),
            "provide enabled and/or group_id / clear_group",
            None,
        ));
    }
    let path = format!("/api/alerts/{id}");
    let value = nest
        .request_json(
            reqwest::Method::PATCH,
            &path,
            Some(&JsonValue::Object(body)),
        )
        .await?;
    json_text_result(&value)
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct AlertsDeleteParams {
    pub id: String,
}

/// DELETE `/api/alerts/:id`.
pub async fn alerts_delete(
    params: AlertsDeleteParams,
    nest: &NestClient,
) -> Result<CallToolResult, McpError> {
    let id = nest_id(&params.id)?;
    let path = format!("/api/alerts/{id}");
    let value = nest
        .request_json(reqwest::Method::DELETE, &path, None)
        .await?;
    json_text_result(&value)
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct AlertsRecordFiringParams {
    pub id: String,
    pub symbol: String,
    pub summary: String,
    #[serde(default)]
    pub payload: Option<JsonValue>,
}

/// POST `/api/alerts/:id/firings`.
pub async fn alerts_record_firing(
    params: AlertsRecordFiringParams,
    nest: &NestClient,
) -> Result<CallToolResult, McpError> {
    let id = nest_id(&params.id)?;
    let mut body = json!({
        "symbol": params.symbol,
        "summary": params.summary,
    });
    if let Some(payload) = params.payload {
        body["payload"] = payload;
    }
    let path = format!("/api/alerts/{id}/firings");
    let value = nest
        .request_json(reqwest::Method::POST, &path, Some(&body))
        .await?;
    json_text_result(&value)
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct AlertsClearHistoryParams {}

/// DELETE `/api/alerts/history`.
pub async fn alerts_clear_history(
    _params: AlertsClearHistoryParams,
    nest: &NestClient,
) -> Result<CallToolResult, McpError> {
    let value = nest
        .request_json(reqwest::Method::DELETE, "/api/alerts/history", None)
        .await?;
    json_text_result(&value)
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct AlertsDeleteFiringParams {
    pub firing_id: String,
}

/// DELETE `/api/alerts/history/:firingId`.
pub async fn alerts_delete_firing(
    params: AlertsDeleteFiringParams,
    nest: &NestClient,
) -> Result<CallToolResult, McpError> {
    let firing_id = nest_id(&params.firing_id)?;
    let path = format!("/api/alerts/history/{firing_id}");
    let value = nest
        .request_json(reqwest::Method::DELETE, &path, None)
        .await?;
    json_text_result(&value)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn prepare_alert_fills_id_and_timestamps() {
        let alert = json!({
            "kind": "candle_sound",
            "name": "BTC 1h",
            "enabled": true,
            "symbol": "BTCUSDT",
            "exchangeId": 1,
            "interval": "60",
            "candleSource": "candles",
            "marketType": "spot",
            "cooldownMs": 0,
            "soundUpId": "beep",
            "soundDownId": "beep",
            "soundFlatId": "beep",
            "playOnUp": true,
            "playOnDown": true,
            "playOnFlat": false,
            "volumeUp": 0.5,
            "volumeDown": 0.5,
            "volumeFlat": 0.5
        });
        let prepared = prepare_alert_definition(alert).expect("prep");
        assert!(prepared["id"].as_str().unwrap().len() > 10);
        assert!(prepared["createdAt"].as_str().unwrap().contains('T'));
        assert!(prepared["updatedAt"].as_str().unwrap().ends_with('Z'));
    }

    #[test]
    fn nest_id_rejects_slash() {
        assert!(nest_id("a/b").is_err());
        assert_eq!(nest_id("abc").unwrap(), "abc");
    }

    #[test]
    fn civil_from_days_unix_epoch() {
        assert_eq!(civil_from_days(0), (1970, 1, 1));
    }
}

#[cfg(test)]
mod live_smoke {
    use super::*;
    use serde_json::json;

    /// Requires Nest at `OT_NEST_URL` (default `http://localhost:3000`).
    #[tokio::test]
    #[ignore = "needs running Nest"]
    async fn create_list_delete_alert() {
        let nest = NestClient::from_env();
        let store = alerts_get_store(AlertsGetStoreParams {}, &nest)
            .await
            .expect("get store");
        assert_ne!(store.content.len(), 0);

        let create = alerts_create(
            AlertsCreateParams {
                alert: json!({
                    "kind": "candle_sound",
                    "name": "mcp-smoke",
                    "enabled": true,
                    "symbol": "BTCUSDT",
                    "exchangeId": 1,
                    "interval": "60",
                    "candleSource": "candles",
                    "marketType": "spot",
                    "cooldownMs": 0,
                    "soundUpId": "default_up",
                    "soundDownId": "default_down",
                    "soundFlatId": "default_flat",
                    "playOnUp": true,
                    "playOnDown": true,
                    "playOnFlat": false,
                    "volumeUp": 0.5,
                    "volumeDown": 0.5,
                    "volumeFlat": 0.5
                }),
            },
            &nest,
        )
        .await
        .expect("create");
        let text = create.content[0].as_text().expect("text").text.clone();
        let created: JsonValue = serde_json::from_str(&text).expect("json");
        let id = created["id"].as_str().expect("id").to_string();

        alerts_delete(AlertsDeleteParams { id }, &nest)
            .await
            .expect("delete");
    }
}
