// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! MCP server type and tool wiring (`tool_router` + `ServerHandler`).
//!
//! Business logic lives in `tools/` and `clients/`. Keep `#[tool]` name/description
//! strings identical to [`crate::tool_catalog::TOOLS`] (enforced by tests).

use rmcp::{
    ServerHandler, handler::server::wrapper::Parameters, model::CallToolResult, tool, tool_handler,
    tool_router,
};

use crate::clients::{NestClient, RustApiClient};
use crate::tool_catalog;
use crate::tools::alerts::{
    AlertsClearHistoryParams, AlertsCreateGroupParams, AlertsCreateParams,
    AlertsDeleteFiringParams, AlertsDeleteGroupParams, AlertsDeleteParams, AlertsGetStoreParams,
    AlertsPatchParams, AlertsRecordFiringParams, AlertsRenameGroupParams,
    AlertsSetGroupEnabledParams, AlertsUpdatePreferencesParams, AlertsUpsertParams,
    alerts_clear_history, alerts_create, alerts_create_group, alerts_delete, alerts_delete_firing,
    alerts_delete_group, alerts_get_store, alerts_patch, alerts_record_firing, alerts_rename_group,
    alerts_set_group_enabled, alerts_update_preferences, alerts_upsert,
};
use crate::tools::indicators::{IndicatorBundleParams, indicator_bundle};
use crate::tools::llm_catalog::{
    EmptyLlmParams, ListLlmModelsParams, list_llm_models, list_llm_providers, list_ollama_models,
};
use crate::tools::markets::{
    FeedSnapshotParams, ListExchangesParams, MarketBrowseParams, MarketBySymbolParams,
    MarketOhlcParams, MarketOrderbookParams, MarketPerformanceParams, MarketPopularParams,
    MarketSearchParams, MarketTradesParams,
};
use crate::tools::pattern::{RecognizePatternParams, recognize_pattern};
use crate::tools::performance::{PerformanceBundleParams, performance_bundle};
use crate::tools::trading_plan::{
    ComputePlanLevelsParams, GenerateTradingPlanParams, compute_plan_levels, generate_trading_plan,
};
use crate::tools::watchlists::{
    WatchlistsAddSymbolParams, WatchlistsCreateListParams, WatchlistsDeleteListParams,
    WatchlistsGetListsParams, WatchlistsGetParams, WatchlistsPricesParams,
    WatchlistsRemoveSymbolParams, watchlists_add_symbol, watchlists_create_list,
    watchlists_delete_list, watchlists_get, watchlists_get_lists, watchlists_prices,
    watchlists_remove_symbol,
};

/// Product MCP server: public tool router plus shared Nest/Rust HTTP clients.
#[derive(Clone)]
pub struct OtMcpServer {
    /// Nest CRUD client for later alert/watchlist tools.
    nest: NestClient,
    /// Rust API client for live feed and later pattern tools.
    rust_api: RustApiClient,
}

#[tool_router]
impl OtMcpServer {
    /// Builds the server with clients from env (`OT_NEST_URL`, `OT_RUST_URL`, …).
    #[must_use]
    pub fn new() -> Self {
        Self {
            nest: NestClient::from_env(),
            rust_api: RustApiClient::from_env(),
        }
    }

    /// Nest client shared by alert/watchlist CRUD tools.
    #[must_use]
    pub const fn nest(&self) -> &NestClient {
        &self.nest
    }

    /// Rust API client shared by live-feed / pattern tools.
    #[must_use]
    pub const fn rust_api(&self) -> &RustApiClient {
        &self.rust_api
    }

    #[tool(
        name = "list_exchanges",
        description = "List supported exchanges (exchange_id, exchange label). Call first to get valid exchange_id for other tools."
    )]
    async fn list_exchanges(
        &self,
        _params: Parameters<ListExchangesParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        crate::tools::markets::list_exchanges()
    }

    #[tool(
        name = "market_search",
        description = "Search symbols (same as API /markets/search). Returns symbol, exchange_id, exchange. Min query length 3."
    )]
    async fn market_search(
        &self,
        params: Parameters<MarketSearchParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        crate::tools::markets::market_search(params.0).await
    }

    #[tool(
        name = "market_popular",
        description = "Popular markets by 24h volume (same as API /markets/popular). Optional exchange_id, quote (default USDT), limit."
    )]
    async fn market_popular(
        &self,
        params: Parameters<MarketPopularParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        crate::tools::markets::market_popular(params.0).await
    }

    #[tool(
        name = "market_browse",
        description = "Browse symbols by exchange and/or quote (same as API /markets/browse). market_type required; exchange_id or quote required."
    )]
    async fn market_browse(
        &self,
        params: Parameters<MarketBrowseParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        crate::tools::markets::market_browse(params.0).await
    }

    #[tool(
        name = "market_by_symbol",
        description = "Ticker for symbol (same as API /markets/{symbol})."
    )]
    async fn market_by_symbol(
        &self,
        params: Parameters<MarketBySymbolParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        crate::tools::markets::market_by_symbol(params.0).await
    }

    #[tool(
        name = "feed_snapshot",
        description = "Live ticker from Rust API WebSocket feed state (bid, ask, spread, stats). Requires running Rust API (OT_RUST_URL). Returns null when no feed entry yet."
    )]
    async fn feed_snapshot(
        &self,
        params: Parameters<FeedSnapshotParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        crate::tools::markets::feed_snapshot(params.0, self.rust_api()).await
    }

    #[tool(
        name = "market_ohlc",
        description = "OHLC candles for symbol/interval. exchange_id is a number; get id→label from list_exchanges."
    )]
    async fn market_ohlc(
        &self,
        params: Parameters<MarketOhlcParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        crate::tools::markets::market_ohlc(params.0).await
    }

    #[tool(
        name = "market_orderbook",
        description = "Live order book from Rust API WebSocket feed (OT_RUST_URL). Returns null when not subscribed yet."
    )]
    async fn market_orderbook(
        &self,
        params: Parameters<MarketOrderbookParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        crate::tools::markets::market_orderbook(params.0, self.rust_api()).await
    }

    #[tool(
        name = "market_trades",
        description = "Recent public trades for symbol (same as API /markets/{symbol}/trades)."
    )]
    async fn market_trades(
        &self,
        params: Parameters<MarketTradesParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        crate::tools::markets::market_trades(params.0).await
    }

    #[tool(
        name = "market_performance",
        description = "Period percent returns 1D/1W/1M/3M/6M/1Y from daily OHLC (same as API /markets/{symbol}/performance)."
    )]
    async fn market_performance(
        &self,
        params: Parameters<MarketPerformanceParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        crate::tools::markets::market_performance(params.0).await
    }

    #[tool(
        name = "indicator_bundle",
        description = "OHLC+volume plus MACD/RSI/MFI for one symbol/interval. Uses same data as market_ohlc and shared indicator crate."
    )]
    async fn indicator_bundle(
        &self,
        params: Parameters<IndicatorBundleParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        indicator_bundle(params.0).await
    }

    #[tool(
        name = "performance_bundle",
        description = "Performance windows (1D, 1W, 1M, 3M, 6M, 1Y) for a symbol using 1d OHLC candles."
    )]
    async fn performance_bundle(
        &self,
        params: Parameters<PerformanceBundleParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        performance_bundle(params.0).await
    }

    #[tool(
        name = "compute_plan_levels",
        description = "OHLC + ticker helper: Nest-shaped level JSON (direction, entry, targets, invalidation, timing) from price slope and fixed %. Not the UI generate-plan action — use generate_trading_plan for that. Params: symbol, timeframe (toolbar 60/240/1D or API 1h/4h/1d), exchange_id, optional market_type and sentiment_hint (bullish|bearish|neutral), context_summary string (empty if none; never null)."
    )]
    async fn compute_plan_levels(
        &self,
        params: Parameters<ComputePlanLevelsParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        compute_plan_levels(params.0).await
    }

    #[tool(
        name = "generate_trading_plan",
        description = "Same as www AI chat with request_plan=true: finance + chat LLMs produce analysis and a structured plan. Args: symbol, timeframe, exchange_id, optional market_type, user_sentiment, message, finance_provider/finance_model, chat_provider/chat_model. Calls OT_RUST_URL POST /llm/trading-plan. Returns analysis, plan, chat. No Nest persist."
    )]
    async fn generate_trading_plan(
        &self,
        params: Parameters<GenerateTradingPlanParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        generate_trading_plan(params.0, self.rust_api()).await
    }

    #[tool(
        name = "list_llm_providers",
        description = "List LLM providers (same as www GET /llm/providers). Use ids with generate_trading_plan / recognize_pattern model knobs."
    )]
    async fn list_llm_providers(
        &self,
        params: Parameters<EmptyLlmParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        list_llm_providers(params.0, self.rust_api()).await
    }

    #[tool(
        name = "list_llm_models",
        description = "List models for a provider (same as www POST /llm/{provider}/models). Pass provider plus optional credentials body fields."
    )]
    async fn list_llm_models(
        &self,
        params: Parameters<ListLlmModelsParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        list_llm_models(params.0, self.rust_api()).await
    }

    #[tool(
        name = "list_ollama_models",
        description = "List local Ollama model tags (same as www GET /llm/ollama/models)."
    )]
    async fn list_ollama_models(
        &self,
        params: Parameters<EmptyLlmParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        list_ollama_models(params.0, self.rust_api()).await
    }

    #[tool(
        name = "recognize_pattern",
        description = "Recognize chart patterns via the same Rust vision path as www AI chat. Requires screenshot_images (base64, same as UI). Optional screenshot_image_entries (chart_type patternReco), chart_viewport, symbol/exchange_id/timeframe, vision_provider/vision_model, request_pattern_illustration. Calls OT_RUST_URL POST /llm/pattern/recognize. Returns patterns[] (+ optional illustration_data_url)."
    )]
    async fn recognize_pattern(
        &self,
        params: Parameters<RecognizePatternParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        recognize_pattern(params.0, self.rust_api()).await
    }

    #[tool(
        name = "alerts_get_store",
        description = "Get Nest alert store (preferences, groups, alerts, history) for the MCP Nest session. Uses OT_NEST_URL; session via ensure or OT_NEST_SESSION."
    )]
    async fn alerts_get_store(
        &self,
        params: Parameters<AlertsGetStoreParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        alerts_get_store(params.0, self.nest()).await
    }

    #[tool(
        name = "alerts_update_preferences",
        description = "PATCH alert preferences: optional global_mute, global_volume, pause_when_hidden (Nest camelCase fields)."
    )]
    async fn alerts_update_preferences(
        &self,
        params: Parameters<AlertsUpdatePreferencesParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        alerts_update_preferences(params.0, self.nest()).await
    }

    #[tool(
        name = "alerts_create_group",
        description = "Create alert group: name, color_index (0..=4), optional id."
    )]
    async fn alerts_create_group(
        &self,
        params: Parameters<AlertsCreateGroupParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        alerts_create_group(params.0, self.nest()).await
    }

    #[tool(
        name = "alerts_rename_group",
        description = "Rename alert group by id."
    )]
    async fn alerts_rename_group(
        &self,
        params: Parameters<AlertsRenameGroupParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        alerts_rename_group(params.0, self.nest()).await
    }

    #[tool(
        name = "alerts_delete_group",
        description = "Delete alert group by id."
    )]
    async fn alerts_delete_group(
        &self,
        params: Parameters<AlertsDeleteGroupParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        alerts_delete_group(params.0, self.nest()).await
    }

    #[tool(
        name = "alerts_set_group_enabled",
        description = "Bulk enable/disable all alerts in a group (id, enabled)."
    )]
    async fn alerts_set_group_enabled(
        &self,
        params: Parameters<AlertsSetGroupEnabledParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        alerts_set_group_enabled(params.0, self.nest()).await
    }

    #[tool(
        name = "alerts_create",
        description = "Create alert. Param alert = full AlertDefinition JSON (kind candle_sound|condition). id/createdAt/updatedAt filled if omitted. Same Nest /api/alerts as www."
    )]
    async fn alerts_create(
        &self,
        params: Parameters<AlertsCreateParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        alerts_create(params.0, self.nest()).await
    }

    #[tool(
        name = "alerts_upsert",
        description = "Upsert alert by id. Params: id, alert (full AlertDefinition; id must match)."
    )]
    async fn alerts_upsert(
        &self,
        params: Parameters<AlertsUpsertParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        alerts_upsert(params.0, self.nest()).await
    }

    #[tool(
        name = "alerts_patch",
        description = "Partially update alert: id plus enabled and/or group_id; set clear_group true to unassign group."
    )]
    async fn alerts_patch(
        &self,
        params: Parameters<AlertsPatchParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        alerts_patch(params.0, self.nest()).await
    }

    #[tool(name = "alerts_delete", description = "Delete alert by id.")]
    async fn alerts_delete(
        &self,
        params: Parameters<AlertsDeleteParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        alerts_delete(params.0, self.nest()).await
    }

    #[tool(
        name = "alerts_record_firing",
        description = "Record a firing for alert id: symbol, summary, optional payload object."
    )]
    async fn alerts_record_firing(
        &self,
        params: Parameters<AlertsRecordFiringParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        alerts_record_firing(params.0, self.nest()).await
    }

    #[tool(
        name = "alerts_clear_history",
        description = "Clear all alert firing history for the Nest session."
    )]
    async fn alerts_clear_history(
        &self,
        params: Parameters<AlertsClearHistoryParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        alerts_clear_history(params.0, self.nest()).await
    }

    #[tool(
        name = "alerts_delete_firing",
        description = "Delete one firing history entry by firing_id."
    )]
    async fn alerts_delete_firing(
        &self,
        params: Parameters<AlertsDeleteFiringParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        alerts_delete_firing(params.0, self.nest()).await
    }

    #[tool(
        name = "watchlists_get",
        description = "Get all watchlist lists with items (Nest GET /api/watchlist). Uses MCP Nest session or OT_NEST_SESSION."
    )]
    async fn watchlists_get(
        &self,
        params: Parameters<WatchlistsGetParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        watchlists_get(params.0, self.nest()).await
    }

    #[tool(
        name = "watchlists_get_lists",
        description = "Get watchlist list metadata only (Nest GET /api/watchlist/lists)."
    )]
    async fn watchlists_get_lists(
        &self,
        params: Parameters<WatchlistsGetListsParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        watchlists_get_lists(params.0, self.nest()).await
    }

    #[tool(
        name = "watchlists_create_list",
        description = "Create watchlist list: name, color_index (0..=4)."
    )]
    async fn watchlists_create_list(
        &self,
        params: Parameters<WatchlistsCreateListParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        watchlists_create_list(params.0, self.nest()).await
    }

    #[tool(
        name = "watchlists_delete_list",
        description = "Delete watchlist list by numeric id (and its items)."
    )]
    async fn watchlists_delete_list(
        &self,
        params: Parameters<WatchlistsDeleteListParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        watchlists_delete_list(params.0, self.nest()).await
    }

    #[tool(
        name = "watchlists_add_symbol",
        description = "Add symbol to a watchlist: symbol, exchange_id, list_id, optional market_type (spot|perpetual)."
    )]
    async fn watchlists_add_symbol(
        &self,
        params: Parameters<WatchlistsAddSymbolParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        watchlists_add_symbol(params.0, self.nest()).await
    }

    #[tool(
        name = "watchlists_remove_symbol",
        description = "Remove symbol from a watchlist: symbol, exchange_id, list_id, optional market_type."
    )]
    async fn watchlists_remove_symbol(
        &self,
        params: Parameters<WatchlistsRemoveSymbolParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        watchlists_remove_symbol(params.0, self.nest()).await
    }

    #[tool(
        name = "watchlists_prices",
        description = "Bulk watchlist prices via Nest POST /api/watchlist/prices. Param items[]: {symbol, exchange_id}."
    )]
    async fn watchlists_prices(
        &self,
        params: Parameters<WatchlistsPricesParams>,
    ) -> Result<CallToolResult, rmcp::model::ErrorData> {
        watchlists_prices(params.0, self.nest()).await
    }
}

impl Default for OtMcpServer {
    fn default() -> Self {
        Self::new()
    }
}

#[tool_handler]
#[allow(clippy::unused_async_trait_impl)]
impl ServerHandler for OtMcpServer {
    fn get_info(&self) -> rmcp::model::ServerConfig {
        let instructions = format!(
            "{} Nest: {}. Rust API: {}.",
            tool_catalog::server_instructions(),
            self.nest().base_url(),
            self.rust_api().base_url()
        );
        rmcp::model::ServerConfig::new(
            rmcp::model::ServerCapabilities::builder()
                .enable_tools()
                .build(),
        )
        .with_instructions(instructions)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tool_catalog::{TOOLS, public_router_names};

    /// Descriptions embedded in `#[tool]` must match [`crate::tool_catalog::TOOLS`].
    #[test]
    fn handler_descriptions_match_catalog() {
        let public = public_router_names();
        assert_eq!(public.len(), TOOLS.len());
        for t in TOOLS {
            assert!(
                public.contains(&t.name),
                "catalog tool {} missing from public list",
                t.name
            );
            let meta = TOOLS.iter().find(|x| x.name == t.name).expect("entry");
            assert_eq!(meta.description, t.description);
        }
        // Spot-check a few #[tool] string literals against catalog (macros cannot share consts).
        let spots = [
            (
                "feed_snapshot",
                "Live ticker from Rust API WebSocket feed state (bid, ask, spread, stats). Requires running Rust API (OT_RUST_URL). Returns null when no feed entry yet.",
            ),
            (
                "market_popular",
                "Popular markets by 24h volume (same as API /markets/popular). Optional exchange_id, quote (default USDT), limit.",
            ),
            (
                "market_browse",
                "Browse symbols by exchange and/or quote (same as API /markets/browse). market_type required; exchange_id or quote required.",
            ),
            (
                "market_performance",
                "Period percent returns 1D/1W/1M/3M/6M/1Y from daily OHLC (same as API /markets/{symbol}/performance).",
            ),
            (
                "indicator_bundle",
                "OHLC+volume plus MACD/RSI/MFI for one symbol/interval. Uses same data as market_ohlc and shared indicator crate.",
            ),
            (
                "performance_bundle",
                "Performance windows (1D, 1W, 1M, 3M, 6M, 1Y) for a symbol using 1d OHLC candles.",
            ),
            (
                "market_orderbook",
                "Live order book from Rust API WebSocket feed (OT_RUST_URL). Returns null when not subscribed yet.",
            ),
            (
                "compute_plan_levels",
                "OHLC + ticker helper: Nest-shaped level JSON (direction, entry, targets, invalidation, timing) from price slope and fixed %. Not the UI generate-plan action — use generate_trading_plan for that. Params: symbol, timeframe (toolbar 60/240/1D or API 1h/4h/1d), exchange_id, optional market_type and sentiment_hint (bullish|bearish|neutral), context_summary string (empty if none; never null).",
            ),
            (
                "generate_trading_plan",
                "Same as www AI chat with request_plan=true: finance + chat LLMs produce analysis and a structured plan. Args: symbol, timeframe, exchange_id, optional market_type, user_sentiment, message, finance_provider/finance_model, chat_provider/chat_model. Calls OT_RUST_URL POST /llm/trading-plan. Returns analysis, plan, chat. No Nest persist.",
            ),
            (
                "list_llm_providers",
                "List LLM providers (same as www GET /llm/providers). Use ids with generate_trading_plan / recognize_pattern model knobs.",
            ),
            (
                "recognize_pattern",
                "Recognize chart patterns via the same Rust vision path as www AI chat. Requires screenshot_images (base64, same as UI). Optional screenshot_image_entries (chart_type patternReco), chart_viewport, symbol/exchange_id/timeframe, vision_provider/vision_model, request_pattern_illustration. Calls OT_RUST_URL POST /llm/pattern/recognize. Returns patterns[] (+ optional illustration_data_url).",
            ),
            (
                "alerts_get_store",
                "Get Nest alert store (preferences, groups, alerts, history) for the MCP Nest session. Uses OT_NEST_URL; session via ensure or OT_NEST_SESSION.",
            ),
            (
                "alerts_create",
                "Create alert. Param alert = full AlertDefinition JSON (kind candle_sound|condition). id/createdAt/updatedAt filled if omitted. Same Nest /api/alerts as www.",
            ),
            (
                "watchlists_get",
                "Get all watchlist lists with items (Nest GET /api/watchlist). Uses MCP Nest session or OT_NEST_SESSION.",
            ),
            (
                "watchlists_add_symbol",
                "Add symbol to a watchlist: symbol, exchange_id, list_id, optional market_type (spot|perpetual).",
            ),
        ];
        for (name, desc) in spots {
            let meta = TOOLS.iter().find(|t| t.name == name).expect("catalog");
            assert_eq!(meta.description, desc, "mismatch for {name}");
        }
    }

    #[test]
    fn server_holds_clients_from_env() {
        let s = OtMcpServer::new();
        assert_ne!(s.nest().base_url(), "");
        assert_ne!(s.rust_api().base_url(), "");
    }
}
