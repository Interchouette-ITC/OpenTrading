// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! REST endpoint for bulk watchlist prices (fallback when WebSocket unavailable).

use crate::error::{ApiError, validation_error_message};
use crate::server::AppState;
use actix_web::{Result as ActixResult, post, web::Data, web::Json};
use futures_util::future::join_all;
use serde::{Deserialize, Serialize};
use validator::Validate;

#[cfg(feature = "swagger-ui")]
use utoipa::ToSchema;

#[derive(Deserialize, Validate)]
#[cfg_attr(feature = "swagger-ui", derive(ToSchema))]
pub struct WatchlistPricesRequest {
    #[validate(length(min = 1))]
    pub items: Vec<WatchlistPriceItem>,
}

#[derive(Deserialize, Serialize, Validate)]
#[cfg_attr(feature = "swagger-ui", derive(ToSchema))]
pub struct WatchlistPriceItem {
    #[validate(length(min = 1, message = "symbol required"))]
    pub symbol: String,
    pub exchange_id: u64,
}

#[derive(Serialize)]
#[cfg_attr(feature = "swagger-ui", derive(ToSchema))]
pub struct WatchlistPriceEntry {
    pub symbol: String,
    pub exchange_id: u64,
    pub last_price: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last_price_display: Option<String>,
    pub price_at_utc_midnight: f64,
    pub volume: f64,
    #[cfg_attr(feature = "swagger-ui", schema(value_type = Object, nullable = true))]
    pub extended: Option<serde_json::Value>,
}

#[utoipa::path(
    post,
    path = "/watchlist/prices",
    tag = "Watchlist",
    summary = "Bulk watchlist prices",
    description = "Returns last_price, price_at_utc_midnight, volume per (symbol, exchange_id); REST fallback when WebSocket unavailable.",
    request_body = WatchlistPricesRequest,
    responses((status = 200, description = "Prices from exchange REST", body = Vec<WatchlistPriceEntry>))
)]
#[post("/watchlist/prices")]
pub async fn watchlist_prices(
    state: Data<AppState>,
    body: Json<WatchlistPricesRequest>,
) -> ActixResult<Json<Vec<WatchlistPriceEntry>>, ApiError> {
    body.0
        .validate()
        .map_err(|e| ApiError::BadRequest(validation_error_message(&e)))?;
    let futs: Vec<_> = body
        .items
        .iter()
        .filter_map(|item| {
            let client = state.exchange_by_id.get(&item.exchange_id)?.clone();
            let symbol = item.symbol.trim().to_string();
            let symbol_out = item.symbol.clone();
            let exchange_id = item.exchange_id;
            Some(async move {
                let t = client.ticker_for_symbol(&symbol).await.ok()?;
                let price_at_utc_midnight = t.price_at_utc_midnight.unwrap_or(0.0);
                let extended_json = t
                    .extended
                    .as_ref()
                    .and_then(|e| serde_json::to_value(e).ok());
                Some(WatchlistPriceEntry {
                    symbol: symbol_out,
                    exchange_id,
                    last_price: t.last_price,
                    last_price_display: t.last_price_display.clone(),
                    price_at_utc_midnight,
                    volume: t.volume,
                    extended: extended_json,
                })
            })
        })
        .collect();
    let results = join_all(futs).await;
    let out: Vec<WatchlistPriceEntry> = results.into_iter().flatten().collect();
    Ok(Json(out))
}
