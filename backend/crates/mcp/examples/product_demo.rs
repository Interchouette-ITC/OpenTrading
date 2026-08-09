// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Live product-MCP demo: one call per domain (optional chart PNG for pattern).
//!
//! ```bash
//! cargo run -p open-trading-mcp --example product_demo
//! cargo run -p open-trading-mcp --example product_demo -- /tmp/chart.png
//! ```

use std::path::PathBuf;

use base64::Engine;
use open_trading_mcp::run_tool;
use serde_json::json;

fn trunc(s: &str, max: usize) -> String {
    let t = s.replace('\n', " ");
    if t.chars().count() <= max {
        return t;
    }
    format!("{}…", t.chars().take(max).collect::<String>())
}

async fn step(name: &str, args: &str) -> Result<String, String> {
    println!("\n=== {name} ===");
    println!("args: {}", trunc(args, 160));
    match run_tool(name, args).await {
        Ok(out) => {
            println!("ok: {}", trunc(&out, 400));
            Ok(out)
        }
        Err(e) => {
            println!("err: {}", e.message);
            Err(e.message.to_string())
        }
    }
}

async fn pin_nest_session() {
    use open_trading_mcp::NestClient;
    let nest = NestClient::from_env();
    if let Err(e) = nest.ensure_session().await {
        eprintln!("nest ensure_session: {}", e.message);
    } else if let Some(cookie) = nest.session_cookie_header().await {
        // run_tool builds a fresh NestClient per call; seed via env.
        // SAFETY: single-threaded demo before other calls; process-local.
        unsafe {
            std::env::set_var("OT_NEST_SESSION", cookie);
        }
        println!("Nest session pinned for demo CRUD");
    }
}

async fn demo_markets_and_plan() {
    let _ = step("list_exchanges", "{}").await;
    let _ = step("market_search", r#"{"q":"BTC","market_type":"spot"}"#).await;
    let _ = step("market_popular", r#"{"quote":"USDT","limit":5}"#).await;
    let _ = step(
        "market_browse",
        r#"{"market_type":"spot","quote":"USDT","limit":5}"#,
    )
    .await;
    let _ = step(
        "market_by_symbol",
        r#"{"symbol":"BTCUSDT","exchange_id":1,"market_type":"spot"}"#,
    )
    .await;
    let _ = step(
        "market_ohlc",
        r#"{"symbol":"BTCUSDT","exchange_id":1,"interval":"1h","limit":24,"market_type":"spot"}"#,
    )
    .await;
    let _ = step(
        "market_trades",
        r#"{"symbol":"BTCUSDT","exchange_id":1,"market_type":"spot","limit":5}"#,
    )
    .await;
    let _ = step(
        "market_performance",
        r#"{"symbol":"BTCUSDT","exchange_id":1,"market_type":"spot"}"#,
    )
    .await;
    let _ = step(
        "feed_snapshot",
        r#"{"symbol":"BTCUSDT","exchange_id":1,"market_type":"spot"}"#,
    )
    .await;
    let _ = step(
        "market_orderbook",
        r#"{"symbol":"BTCUSDT","exchange_id":1,"market_type":"spot"}"#,
    )
    .await;
    let _ = step(
        "indicator_bundle",
        r#"{"symbol":"BTCUSDT","exchange_id":1,"interval":"1h"}"#,
    )
    .await;
    let _ = step(
        "performance_bundle",
        r#"{"symbol":"BTCUSDT","exchange_id":1}"#,
    )
    .await;
    let _ = step(
        "compute_plan_levels",
        r#"{
            "symbol":"BTCUSDT",
            "timeframe":"1h",
            "exchange_id":1,
            "market_type":"spot",
            "sentiment_hint":"neutral",
            "context_summary":""
        }"#,
    )
    .await;
    let _ = step("list_llm_providers", "{}").await;
}

async fn demo_alerts() {
    let _ = step("alerts_get_store", "{}").await;
    let group = step(
        "alerts_create_group",
        r#"{"name":"mcp-demo","color_index":1}"#,
    )
    .await;
    if let Ok(g) = &group
        && let Ok(v) = serde_json::from_str::<serde_json::Value>(g)
        && let Some(id) = v.get("id").and_then(|x| x.as_str())
    {
        demo_alert_group(id).await;
    }
    let _ = step(
        "alerts_update_preferences",
        r#"{"global_mute":false,"global_volume":0.4}"#,
    )
    .await;
}

async fn demo_alert_group(id: &str) {
    let _ = step(
        "alerts_rename_group",
        &json!({ "id": id, "name": "mcp-demo-renamed" }).to_string(),
    )
    .await;
    let _ = step(
        "alerts_set_group_enabled",
        &json!({ "id": id, "enabled": true }).to_string(),
    )
    .await;
    let create = step(
        "alerts_create",
        &json!({
            "alert": {
                "kind": "candle_sound",
                "name": "mcp-demo-btc",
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
                "volumeFlat": 0.5,
                "groupId": id
            }
        })
        .to_string(),
    )
    .await;
    if let Ok(a) = &create
        && let Ok(av) = serde_json::from_str::<serde_json::Value>(a)
        && let Some(aid) = av.get("id").and_then(|x| x.as_str())
    {
        let _ = step(
            "alerts_patch",
            &json!({ "id": aid, "enabled": false }).to_string(),
        )
        .await;
        let _ = step(
            "alerts_record_firing",
            &json!({
                "id": aid,
                "symbol": "BTCUSDT",
                "summary": "mcp demo fire",
                "payload": { "direction": "up" }
            })
            .to_string(),
        )
        .await;
        let _ = step("alerts_delete", &json!({ "id": aid }).to_string()).await;
    }
    let _ = step("alerts_delete_group", &json!({ "id": id }).to_string()).await;
}

async fn demo_watchlists() {
    let _ = step("watchlists_get_lists", "{}").await;
    let list = step(
        "watchlists_create_list",
        r#"{"name":"mcp-demo-wl","color_index":2}"#,
    )
    .await;
    if let Ok(l) = &list
        && let Ok(v) = serde_json::from_str::<serde_json::Value>(l)
        && let Some(lid) = v.get("id").and_then(serde_json::Value::as_u64)
    {
        let _ = step(
            "watchlists_add_symbol",
            &json!({
                "symbol": "BTCUSDT",
                "exchange_id": 1,
                "list_id": lid,
                "market_type": "spot"
            })
            .to_string(),
        )
        .await;
        let _ = step("watchlists_get", "{}").await;
        let _ = step(
            "watchlists_prices",
            r#"{"items":[{"symbol":"BTCUSDT","exchange_id":1}]}"#,
        )
        .await;
        let _ = step(
            "watchlists_remove_symbol",
            &json!({
                "symbol": "BTCUSDT",
                "exchange_id": 1,
                "list_id": lid,
                "market_type": "spot"
            })
            .to_string(),
        )
        .await;
        let _ = step("watchlists_delete_list", &json!({ "id": lid }).to_string()).await;
    }
}

async fn demo_pattern(png_path: Option<PathBuf>) {
    match png_path {
        Some(path) if path.is_file() => {
            let bytes = std::fs::read(&path).expect("read png");
            let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
            let args = json!({
                "screenshot_images": [b64],
                "screenshot_image_entries": [{
                    "index": 0,
                    "label": "Price · 1h",
                    "origin": "in view",
                    "chart_type": "patternReco",
                    "timeframe": "60",
                    "symbol": "BTCUSDT",
                    "exchange_id": 1
                }],
                "symbol": "BTCUSDT",
                "exchange_id": 1,
                "timeframe": "60",
                "chart_viewport": {
                    "bar_offset": 0,
                    "bar_count": 120,
                    "last_candle_index": 100,
                    "price_low": 50000.0,
                    "price_high": 70000.0
                },
                "request_pattern_illustration": false
            });
            println!("\n=== recognize_pattern (PNG {} bytes) ===", bytes.len());
            let _ = step("recognize_pattern", &args.to_string()).await;
        }
        Some(path) => println!(
            "\n=== recognize_pattern SKIP (missing file {}) ===",
            path.display()
        ),
        None => {
            println!("\n=== recognize_pattern SKIP (pass a chart PNG path as argv[1]) ===");
            let _ = step("recognize_pattern", r#"{"screenshot_images":[]}"#).await;
        }
    }
}

#[tokio::main]
async fn main() {
    let png_path = std::env::args().nth(1).map(PathBuf::from);
    pin_nest_session().await;
    demo_markets_and_plan().await;
    demo_alerts().await;
    demo_watchlists().await;
    demo_pattern(png_path).await;
    println!("\n=== demo finished ===");
}
