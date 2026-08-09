// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

use crate::app_config;
use crate::constants::{LLM_MAX_PAYLOAD_SIZE, TICK_BROADCAST_CAPACITY};
use crate::database;
use crate::error::ApiError;
use crate::routes;
use actix_cors::Cors;
use actix_web::{App, HttpServer, web, web::Data};
use open_trading_api::VERSION;
use sea_orm::{Database, DatabaseConnection};
use std::collections::HashMap;
use std::sync::Arc;
use std::sync::atomic::AtomicU64;
use tokio::sync::broadcast;

#[cfg(feature = "swagger-ui")]
use utoipa::OpenApi;
#[cfg(feature = "swagger-ui")]
use utoipa_swagger_ui::SwaggerUi;

#[cfg(feature = "swagger-ui")]
const SWAGGER_DOCS_URL_TEMPLATE: &str = "http://{}/docs/";

const MCP_BIN_NAME: &str = "open-trading-mcp";

fn mcp_enabled() -> bool {
    std::env::var("MCP_ENABLED").is_ok_and(|v| v.eq_ignore_ascii_case("true"))
}

/// Path to MCP binary: `MCP_BIN` env, or same directory as the running API binary (dev).
fn mcp_bin_path() -> String {
    if let Ok(path) = std::env::var("MCP_BIN") {
        return path;
    }
    std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(|p| p.join(MCP_BIN_NAME)))
        .map_or_else(
            || MCP_BIN_NAME.to_string(),
            |p| p.to_string_lossy().into_owned(),
        )
}

#[derive(Clone)]
pub struct AppState {
    pub db: DatabaseConnection,
    pub exchange_by_id: Arc<HashMap<u64, Arc<dyn open_trading_exchange::MarketDataClient>>>,
    /// In-memory ticker snapshots keyed by exchange and symbol; updated by feed tasks.
    pub ticker_state: Arc<open_trading_exchange::TickerState>,
    /// In-memory order book snapshots keyed by instrument; updated by depth feed tasks.
    pub order_book_state: Arc<open_trading_exchange::OrderBookState>,
    /// Per-exchange symbol set from active subscription connections.
    pub subscription_registry: Arc<open_trading_exchange::SubscriptionRegistry>,
    /// Per-exchange instrument set from order book subscription connections.
    pub order_book_subscription_registry: Arc<open_trading_exchange::OrderBookSubscriptionRegistry>,
    /// Monotonic id allocator for WebSocket registry entries.
    pub next_connection_id: Arc<AtomicU64>,
    /// Broadcast channel for feed ticker updates as `(symbol, exchange_id)`.
    pub tick_tx: broadcast::Sender<(String, u64)>,
    /// When true, WebSocket market streams are disabled.
    pub force_rest_mode: bool,
    /// Optional MCP client handle for tool-capable LLM requests.
    pub mcp_client: Option<Arc<open_trading_llm::McpClient>>,
}

impl AppState {
    /// Returns the exchange client for the given id, or `ApiError::NotFound` if unknown.
    pub fn get_exchange_client(
        &self,
        exchange_id: u64,
    ) -> Result<&Arc<dyn open_trading_exchange::MarketDataClient>, ApiError> {
        self.exchange_by_id
            .get(&exchange_id)
            .ok_or_else(|| ApiError::NotFound(format!("Exchange id {exchange_id} not found")))
    }
}

fn spawn_exchange_feeds(
    ticker_state: &Arc<open_trading_exchange::TickerState>,
    order_book_state: &Arc<open_trading_exchange::OrderBookState>,
    subscription_registry: &Arc<open_trading_exchange::SubscriptionRegistry>,
    order_book_subscription_registry: &Arc<open_trading_exchange::OrderBookSubscriptionRegistry>,
    tick_tx: &broadcast::Sender<(String, u64)>,
) {
    open_trading_exchange::spawn_all_feeds(
        ticker_state,
        order_book_state,
        subscription_registry,
        order_book_subscription_registry,
        tick_tx,
    );
    tracing::info!("Exchange feeds started (ticker and depth subscriptions)");
}

async fn spawn_mcp_client() -> std::io::Result<Option<Arc<open_trading_llm::McpClient>>> {
    if !mcp_enabled() {
        tracing::info!("MCP disabled (set MCP_ENABLED=true to enable LLM tools)");
        return Ok(None);
    }
    let bin = mcp_bin_path();
    match open_trading_llm::McpClient::spawn(&bin).await {
        Ok(client) => {
            tracing::info!(bin = %bin, "MCP client spawned");
            Ok(Some(Arc::new(client)))
        }
        Err(error) => {
            tracing::error!(bin = %bin, error = %error, "MCP spawn failed; startup failing");
            Err(std::io::Error::new(
                std::io::ErrorKind::ConnectionRefused,
                format!("MCP spawn failed: {error}"),
            ))
        }
    }
}

/// `actix_web` `HttpServer` and app closure capture `Rc` types that are not `Send`.
#[allow(clippy::future_not_send)]
pub async fn run_server(config: app_config::Config) -> std::io::Result<()> {
    rustls::crypto::aws_lc_rs::default_provider()
        .install_default()
        .expect("failed to install Rustls crypto provider");
    let database_url = database::database_url();
    let db = Database::connect(&database_url)
        .await
        .expect("PostgreSQL connection failed (check POSTGRES_* env vars)");
    tracing::info!("PostgreSQL connected via Sea-ORM");

    let exchange_by_id: HashMap<u64, _> = open_trading_exchange::all_descriptors()
        .iter()
        .map(|d| {
            (
                d.exchange as u64,
                open_trading_exchange::market_data_client(d.exchange),
            )
        })
        .collect();

    let ticker_state = Arc::new(open_trading_exchange::TickerState::new());
    let order_book_state = Arc::new(open_trading_exchange::OrderBookState::new());
    let subscription_registry = Arc::new(open_trading_exchange::SubscriptionRegistry::new());
    let order_book_subscription_registry =
        Arc::new(open_trading_exchange::OrderBookSubscriptionRegistry::new());
    let (tick_tx, _) = broadcast::channel(TICK_BROADCAST_CAPACITY);
    if config.force_rest_mode() {
        tracing::info!("Exchange feeds disabled (FORCE_REST_MODE=1); watchlist uses REST only");
    } else {
        spawn_exchange_feeds(
            &ticker_state,
            &order_book_state,
            &subscription_registry,
            &order_book_subscription_registry,
            &tick_tx,
        );
    }
    shared::markets::warm_popular_markets_cache();

    let mcp_client = spawn_mcp_client().await?;

    let state = AppState {
        db,
        exchange_by_id: Arc::new(exchange_by_id),
        ticker_state,
        order_book_state,
        subscription_registry,
        order_book_subscription_registry,
        next_connection_id: Arc::new(AtomicU64::new(0)),
        tick_tx,
        force_rest_mode: config.force_rest_mode(),
        mcp_client,
    };

    let addr = config.listen_addr();
    crate::slack::log_startup_status();
    tracing::info!("listening on http://{}", addr);
    #[cfg(feature = "swagger-ui")]
    tracing::info!(
        "📚 Swagger documentation available at: {}",
        SWAGGER_DOCS_URL_TEMPLATE.replace("{}", &addr)
    );

    HttpServer::new(move || {
        let cors = Cors::permissive();
        #[cfg(feature = "swagger-ui")]
        let mut openapi = routes::ApiDoc::openapi();
        #[cfg(feature = "swagger-ui")]
        {
            openapi.info.title = "OpenTrading API".to_string();
            openapi.info.description =
                Some("HTTP API server for open-trading (exchange data, LLM)".to_string());
            openapi.info.version = VERSION.to_string();
        }
        let mut app = App::new()
            .app_data(Data::new(state.clone()))
            .app_data(web::PayloadConfig::new(LLM_MAX_PAYLOAD_SIZE))
            .wrap(cors)
            .configure(routes::configure_routes);
        #[cfg(feature = "swagger-ui")]
        {
            app = app.service(SwaggerUi::new("/docs/{_:.*}").url("/docs/openapi.json", openapi));
        }
        app
    })
    .bind(&addr)?
    .run()
    .await
}
