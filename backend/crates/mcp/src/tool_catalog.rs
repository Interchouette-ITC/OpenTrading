// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Canonical MCP tool names and descriptions.
//!
//! Keep `handler.rs` `#[tool]` attributes and `in_process` dispatch in sync with
//! [`TOOLS`]. Tests in this module enforce name sets and description equality.

/// Metadata for one product MCP tool.
#[derive(Clone, Copy, Debug)]
pub struct ToolMeta {
    /// Tool name exposed to MCP clients and in-process callers.
    pub name: &'static str,
    /// Human description for `tools/list` and LLM tool defs.
    pub description: &'static str,
    /// When true, the tool must be registered on the stdio/HTTP router.
    pub on_public_router: bool,
}

/// Single source of truth for tool names, descriptions, and public-router flags.
pub const TOOLS: &[ToolMeta] = &[
    ToolMeta {
        name: "list_exchanges",
        description: "List supported exchanges (exchange_id, exchange label). Call first to get valid exchange_id for other tools.",
        on_public_router: true,
    },
    ToolMeta {
        name: "market_search",
        description: "Search symbols (same as API /markets/search). Returns symbol, exchange_id, exchange. Min query length 3.",
        on_public_router: true,
    },
    ToolMeta {
        name: "market_popular",
        description: "Popular markets by 24h volume (same as API /markets/popular). Optional exchange_id, quote (default USDT), limit.",
        on_public_router: true,
    },
    ToolMeta {
        name: "market_browse",
        description: "Browse symbols by exchange and/or quote (same as API /markets/browse). market_type required; exchange_id or quote required.",
        on_public_router: true,
    },
    ToolMeta {
        name: "market_by_symbol",
        description: "Ticker for symbol (same as API /markets/{symbol}).",
        on_public_router: true,
    },
    ToolMeta {
        name: "feed_snapshot",
        description: "Live ticker from Rust API WebSocket feed state (bid, ask, spread, stats). Requires running Rust API (OT_RUST_URL). Returns null when no feed entry yet.",
        on_public_router: true,
    },
    ToolMeta {
        name: "market_ohlc",
        description: "OHLC candles for symbol/interval. exchange_id is a number; get id→label from list_exchanges.",
        on_public_router: true,
    },
    ToolMeta {
        name: "market_orderbook",
        description: "Live order book from Rust API WebSocket feed (OT_RUST_URL). Returns null when not subscribed yet.",
        on_public_router: true,
    },
    ToolMeta {
        name: "market_trades",
        description: "Recent public trades for symbol (same as API /markets/{symbol}/trades).",
        on_public_router: true,
    },
    ToolMeta {
        name: "market_performance",
        description: "Period percent returns 1D/1W/1M/3M/6M/1Y from daily OHLC (same as API /markets/{symbol}/performance).",
        on_public_router: true,
    },
    ToolMeta {
        name: "indicator_bundle",
        description: "OHLC+volume plus MACD/RSI/MFI for one symbol/interval. Uses same data as market_ohlc and shared indicator crate.",
        on_public_router: true,
    },
    ToolMeta {
        name: "performance_bundle",
        description: "Performance windows (1D, 1W, 1M, 3M, 6M, 1Y) for a symbol using 1d OHLC candles.",
        on_public_router: true,
    },
    ToolMeta {
        name: "compute_plan_levels",
        description: "OHLC + ticker helper: Nest-shaped level JSON (direction, entry, targets, invalidation, timing) from price slope and fixed %. Not the UI generate-plan action — use generate_trading_plan for that. Params: symbol, timeframe (toolbar 60/240/1D or API 1h/4h/1d), exchange_id, optional market_type and sentiment_hint (bullish|bearish|neutral), context_summary string (empty if none; never null).",
        on_public_router: true,
    },
    ToolMeta {
        name: "generate_trading_plan",
        description: "Same as www AI chat with request_plan=true: finance + chat LLMs produce analysis and a structured plan. Args: symbol, timeframe, exchange_id, optional market_type, user_sentiment, message, finance_provider/finance_model, chat_provider/chat_model. Calls OT_RUST_URL POST /llm/trading-plan. Returns analysis, plan, chat. No Nest persist.",
        on_public_router: true,
    },
    ToolMeta {
        name: "list_llm_providers",
        description: "List LLM providers (same as www GET /llm/providers). Use ids with generate_trading_plan / recognize_pattern model knobs.",
        on_public_router: true,
    },
    ToolMeta {
        name: "list_llm_models",
        description: "List models for a provider (same as www POST /llm/{provider}/models). Pass provider plus optional credentials body fields.",
        on_public_router: true,
    },
    ToolMeta {
        name: "list_ollama_models",
        description: "List local Ollama model tags (same as www GET /llm/ollama/models).",
        on_public_router: true,
    },
    ToolMeta {
        name: "recognize_pattern",
        description: "Recognize chart patterns via the same Rust vision path as www AI chat. Requires screenshot_images (base64, same as UI). Optional screenshot_image_entries (chart_type patternReco), chart_viewport, symbol/exchange_id/timeframe, vision_provider/vision_model, request_pattern_illustration. Calls OT_RUST_URL POST /llm/pattern/recognize. Returns patterns[] (+ optional illustration_data_url).",
        on_public_router: true,
    },
    ToolMeta {
        name: "alerts_get_store",
        description: "Get Nest alert store (preferences, groups, alerts, history) for the MCP Nest session. Uses OT_NEST_URL; session via ensure or OT_NEST_SESSION.",
        on_public_router: true,
    },
    ToolMeta {
        name: "alerts_update_preferences",
        description: "PATCH alert preferences: optional global_mute, global_volume, pause_when_hidden (Nest camelCase fields).",
        on_public_router: true,
    },
    ToolMeta {
        name: "alerts_create_group",
        description: "Create alert group: name, color_index (0..=4), optional id.",
        on_public_router: true,
    },
    ToolMeta {
        name: "alerts_rename_group",
        description: "Rename alert group by id.",
        on_public_router: true,
    },
    ToolMeta {
        name: "alerts_delete_group",
        description: "Delete alert group by id.",
        on_public_router: true,
    },
    ToolMeta {
        name: "alerts_set_group_enabled",
        description: "Bulk enable/disable all alerts in a group (id, enabled).",
        on_public_router: true,
    },
    ToolMeta {
        name: "alerts_create",
        description: "Create alert. Param alert = full AlertDefinition JSON (kind candle_sound|condition). id/createdAt/updatedAt filled if omitted. Same Nest /api/alerts as www.",
        on_public_router: true,
    },
    ToolMeta {
        name: "alerts_upsert",
        description: "Upsert alert by id. Params: id, alert (full AlertDefinition; id must match).",
        on_public_router: true,
    },
    ToolMeta {
        name: "alerts_patch",
        description: "Partially update alert: id plus enabled and/or group_id; set clear_group true to unassign group.",
        on_public_router: true,
    },
    ToolMeta {
        name: "alerts_delete",
        description: "Delete alert by id.",
        on_public_router: true,
    },
    ToolMeta {
        name: "alerts_record_firing",
        description: "Record a firing for alert id: symbol, summary, optional payload object.",
        on_public_router: true,
    },
    ToolMeta {
        name: "alerts_clear_history",
        description: "Clear all alert firing history for the Nest session.",
        on_public_router: true,
    },
    ToolMeta {
        name: "alerts_delete_firing",
        description: "Delete one firing history entry by firing_id.",
        on_public_router: true,
    },
    ToolMeta {
        name: "watchlists_get",
        description: "Get all watchlist lists with items (Nest GET /api/watchlist). Uses MCP Nest session or OT_NEST_SESSION.",
        on_public_router: true,
    },
    ToolMeta {
        name: "watchlists_get_lists",
        description: "Get watchlist list metadata only (Nest GET /api/watchlist/lists).",
        on_public_router: true,
    },
    ToolMeta {
        name: "watchlists_create_list",
        description: "Create watchlist list: name, color_index (0..=4).",
        on_public_router: true,
    },
    ToolMeta {
        name: "watchlists_delete_list",
        description: "Delete watchlist list by numeric id (and its items).",
        on_public_router: true,
    },
    ToolMeta {
        name: "watchlists_add_symbol",
        description: "Add symbol to a watchlist: symbol, exchange_id, list_id, optional market_type (spot|perpetual).",
        on_public_router: true,
    },
    ToolMeta {
        name: "watchlists_remove_symbol",
        description: "Remove symbol from a watchlist: symbol, exchange_id, list_id, optional market_type.",
        on_public_router: true,
    },
    ToolMeta {
        name: "watchlists_prices",
        description: "Bulk watchlist prices via Nest POST /api/watchlist/prices. Param items[]: {symbol, exchange_id}.",
        on_public_router: true,
    },
];

/// Names registered on the public stdio/HTTP router (order matches [`TOOLS`] filter).
#[must_use]
pub fn public_router_names() -> Vec<&'static str> {
    TOOLS
        .iter()
        .filter(|t| t.on_public_router)
        .map(|t| t.name)
        .collect()
}

/// Number of tools on the public router (for startup logs / client checks).
#[must_use]
pub fn public_tool_count() -> usize {
    TOOLS.iter().filter(|t| t.on_public_router).count()
}

/// All known tool names (in-process + public).
#[must_use]
pub fn all_tool_names() -> Vec<&'static str> {
    TOOLS.iter().map(|t| t.name).collect()
}

/// Stable server instructions for MCP clients (domains + call `list_exchanges` first).
#[must_use]
pub fn server_instructions() -> String {
    let public = public_router_names().join(", ");
    format!(
        "OpenTrading product MCP. Call list_exchanges first for valid exchange_id values. \
         Domains: markets (search, popular, browse, ticker, OHLC, orderbook, trades, feed, performance), \
         indicators, performance_bundle, trading plan, pattern recognition, alerts, watchlists (Nest session CRUD). \
         Live feed/orderbook need a running Rust API (OT_RUST_URL). \
         Alerts/watchlists need Nest (OT_NEST_URL); optional OT_NEST_SESSION shares a browser session cookie. \
         Public tools: {public}. \
         Prefer structured tool results; do not assume a browser UI is open."
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn public_names_are_subset_of_all() {
        let all = all_tool_names();
        for name in public_router_names() {
            assert!(
                all.contains(&name),
                "public tool {name} missing from all_tool_names"
            );
        }
    }

    #[test]
    fn tool_names_unique() {
        let mut seen = std::collections::BTreeSet::new();
        for t in TOOLS {
            assert!(seen.insert(t.name), "duplicate tool name {}", t.name);
        }
    }

    #[test]
    fn public_router_expected_set() {
        assert_eq!(
            public_router_names(),
            vec![
                "list_exchanges",
                "market_search",
                "market_popular",
                "market_browse",
                "market_by_symbol",
                "feed_snapshot",
                "market_ohlc",
                "market_orderbook",
                "market_trades",
                "market_performance",
                "indicator_bundle",
                "performance_bundle",
                "compute_plan_levels",
                "generate_trading_plan",
                "list_llm_providers",
                "list_llm_models",
                "list_ollama_models",
                "recognize_pattern",
                "alerts_get_store",
                "alerts_update_preferences",
                "alerts_create_group",
                "alerts_rename_group",
                "alerts_delete_group",
                "alerts_set_group_enabled",
                "alerts_create",
                "alerts_upsert",
                "alerts_patch",
                "alerts_delete",
                "alerts_record_firing",
                "alerts_clear_history",
                "alerts_delete_firing",
                "watchlists_get",
                "watchlists_get_lists",
                "watchlists_create_list",
                "watchlists_delete_list",
                "watchlists_add_symbol",
                "watchlists_remove_symbol",
                "watchlists_prices",
            ]
        );
    }

    #[test]
    fn all_tools_are_public() {
        assert!(TOOLS.iter().all(|t| t.on_public_router));
    }

    #[test]
    fn server_instructions_mention_list_exchanges() {
        let s = server_instructions();
        assert!(s.contains("list_exchanges"));
        assert!(s.contains("OpenTrading"));
        assert!(s.contains("OT_RUST_URL"));
    }
}
