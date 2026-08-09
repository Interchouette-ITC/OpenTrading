// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Readiness check that verifies the database connection.

use crate::VERSION;
use crate::server::AppState;
use actix_web::{HttpResponse, Result as ActixResult, get, web::Data};
use sea_orm::ConnectionTrait;
use serde::Serialize;
use utoipa::ToSchema;

#[derive(Serialize, ToSchema, Debug)]
pub struct HealthResult {
    pub status: String,
    pub service: String,
    pub version: String,
}

fn build_health_result() -> HealthResult {
    HealthResult {
        status: "healthy".to_string(),
        service: "OpenTrading API".to_string(),
        version: VERSION.to_string(),
    }
}

/// Returns 200 with service metadata if the database is reachable (runs SELECT 1).
#[cfg_attr(
    feature = "swagger-ui",
    utoipa::path(
        get,
        path = "/health",
        tag = "Health",
        responses((status = 200, description = "DB reachable", body = HealthResult))
    )
)]
#[get("/health")]
pub async fn health(state: Data<AppState>) -> ActixResult<HttpResponse> {
    state
        .db
        .execute_unprepared("SELECT 1")
        .await
        .map_err(actix_web::error::ErrorInternalServerError)?;
    Ok(HttpResponse::Ok().json(build_health_result()))
}
