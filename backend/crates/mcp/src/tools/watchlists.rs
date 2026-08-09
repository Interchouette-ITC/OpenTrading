// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Watchlist CRUD tools: Nest `/api/watchlist` (same store as www for a shared session).

use rmcp::model::{CallToolResult, ContentBlock, ErrorCode, ErrorData as McpError};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use serde_json::{Value as JsonValue, json};

use crate::clients::NestClient;
use crate::tools::markets::exchange_id_from_value;

fn json_text_result(value: &JsonValue) -> Result<CallToolResult, McpError> {
    Ok(CallToolResult::success(vec![ContentBlock::text(
        serde_json::to_string(value)
            .map_err(|e| McpError::new(ErrorCode(-32603), e.to_string(), None))?,
    )]))
}

fn form_encode(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for b in value.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char);
            }
            b' ' => out.push('+'),
            _ => {
                use std::fmt::Write as _;
                let _ = write!(out, "%{b:02X}");
            }
        }
    }
    out
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct WatchlistsGetParams {}

/// GET `/api/watchlist` — all lists with items.
pub async fn watchlists_get(
    _params: WatchlistsGetParams,
    nest: &NestClient,
) -> Result<CallToolResult, McpError> {
    let value = nest
        .request_json(reqwest::Method::GET, "/api/watchlist", None)
        .await?;
    json_text_result(&value)
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct WatchlistsGetListsParams {}

/// GET `/api/watchlist/lists` — list metadata only.
pub async fn watchlists_get_lists(
    _params: WatchlistsGetListsParams,
    nest: &NestClient,
) -> Result<CallToolResult, McpError> {
    let value = nest
        .request_json(reqwest::Method::GET, "/api/watchlist/lists", None)
        .await?;
    json_text_result(&value)
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct WatchlistsCreateListParams {
    pub name: String,
    #[schemars(description = "Color index 0..=4")]
    pub color_index: u8,
}

/// POST `/api/watchlist/lists`.
pub async fn watchlists_create_list(
    params: WatchlistsCreateListParams,
    nest: &NestClient,
) -> Result<CallToolResult, McpError> {
    let body = json!({
        "name": params.name,
        "color_index": params.color_index,
    });
    let value = nest
        .request_json(reqwest::Method::POST, "/api/watchlist/lists", Some(&body))
        .await?;
    json_text_result(&value)
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct WatchlistsDeleteListParams {
    pub id: u64,
}

/// DELETE `/api/watchlist/lists/:id`.
pub async fn watchlists_delete_list(
    params: WatchlistsDeleteListParams,
    nest: &NestClient,
) -> Result<CallToolResult, McpError> {
    let path = format!("/api/watchlist/lists/{}", params.id);
    let value = nest
        .request_json(reqwest::Method::DELETE, &path, None)
        .await?;
    json_text_result(&value)
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct WatchlistsAddSymbolParams {
    pub symbol: String,
    #[serde(deserialize_with = "exchange_id_from_value")]
    pub exchange_id: u64,
    pub list_id: u64,
    #[serde(default)]
    pub market_type: Option<String>,
}

/// POST `/api/watchlist` — add symbol to a list.
pub async fn watchlists_add_symbol(
    params: WatchlistsAddSymbolParams,
    nest: &NestClient,
) -> Result<CallToolResult, McpError> {
    let mut body = json!({
        "symbol": params.symbol.trim(),
        "exchange_id": params.exchange_id,
        "list_id": params.list_id,
    });
    if let Some(mt) = params.market_type.filter(|s| !s.trim().is_empty()) {
        body["market_type"] = json!(mt);
    }
    let value = nest
        .request_json(reqwest::Method::POST, "/api/watchlist", Some(&body))
        .await?;
    json_text_result(&value)
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct WatchlistsRemoveSymbolParams {
    pub symbol: String,
    #[serde(deserialize_with = "exchange_id_from_value")]
    pub exchange_id: u64,
    pub list_id: u64,
    #[serde(default)]
    pub market_type: Option<String>,
}

/// DELETE `/api/watchlist?symbol=&exchange_id=&list_id=` (+ optional `market_type`).
pub async fn watchlists_remove_symbol(
    params: WatchlistsRemoveSymbolParams,
    nest: &NestClient,
) -> Result<CallToolResult, McpError> {
    let mut path = format!(
        "/api/watchlist?symbol={}&exchange_id={}&list_id={}",
        form_encode(params.symbol.trim()),
        params.exchange_id,
        params.list_id
    );
    if let Some(mt) = params.market_type.filter(|s| !s.trim().is_empty()) {
        path.push_str("&market_type=");
        path.push_str(&form_encode(mt.trim()));
    }
    let value = nest
        .request_json(reqwest::Method::DELETE, &path, None)
        .await?;
    json_text_result(&value)
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct WatchlistPriceItemParams {
    pub symbol: String,
    #[serde(deserialize_with = "exchange_id_from_value")]
    pub exchange_id: u64,
}

#[derive(Serialize, Deserialize, JsonSchema)]
pub struct WatchlistsPricesParams {
    pub items: Vec<WatchlistPriceItemParams>,
}

/// POST `/api/watchlist/prices` — bulk last/midnight prices (Nest → Rust proxy).
pub async fn watchlists_prices(
    params: WatchlistsPricesParams,
    nest: &NestClient,
) -> Result<CallToolResult, McpError> {
    let items: Vec<JsonValue> = params
        .items
        .into_iter()
        .map(|i| {
            json!({
                "symbol": i.symbol.trim(),
                "exchange_id": i.exchange_id,
            })
        })
        .collect();
    let body = json!({ "items": items });
    let value = nest
        .request_json(reqwest::Method::POST, "/api/watchlist/prices", Some(&body))
        .await?;
    json_text_result(&value)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn form_encode_symbol() {
        assert_eq!(form_encode("BTCUSDT"), "BTCUSDT");
        assert_eq!(form_encode("a b"), "a+b");
    }

    #[test]
    fn add_symbol_params_accept_string_exchange_id() {
        let p: WatchlistsAddSymbolParams = serde_json::from_str(
            r#"{"symbol":"BTCUSDT","exchange_id":"1","list_id":2,"market_type":"spot"}"#,
        )
        .expect("parse");
        assert_eq!(p.exchange_id, 1);
        assert_eq!(p.list_id, 2);
    }
}

#[cfg(test)]
mod live_smoke {
    use super::*;

    /// Requires Nest at `OT_NEST_URL` (default `http://localhost:3000`).
    #[tokio::test]
    #[ignore = "needs running Nest"]
    async fn create_add_remove_delete() {
        let nest = NestClient::from_env();
        let created = watchlists_create_list(
            WatchlistsCreateListParams {
                name: "mcp-wl-smoke".into(),
                color_index: 0,
            },
            &nest,
        )
        .await
        .expect("create list");
        let text = created.content[0].as_text().expect("text").text.clone();
        let list: JsonValue = serde_json::from_str(&text).expect("json");
        let list_id = list["id"].as_u64().expect("id");

        watchlists_add_symbol(
            WatchlistsAddSymbolParams {
                symbol: "BTCUSDT".into(),
                exchange_id: 1,
                list_id,
                market_type: Some("spot".into()),
            },
            &nest,
        )
        .await
        .expect("add");

        let store = watchlists_get(WatchlistsGetParams {}, &nest)
            .await
            .expect("get");
        assert_ne!(store.content.len(), 0);

        watchlists_remove_symbol(
            WatchlistsRemoveSymbolParams {
                symbol: "BTCUSDT".into(),
                exchange_id: 1,
                list_id,
                market_type: Some("spot".into()),
            },
            &nest,
        )
        .await
        .expect("remove");

        watchlists_delete_list(WatchlistsDeleteListParams { id: list_id }, &nest)
            .await
            .expect("delete list");
    }
}
