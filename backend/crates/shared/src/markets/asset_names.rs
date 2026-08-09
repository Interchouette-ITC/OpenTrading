// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Symbol → display name and icon URL (`CoinGecko` cache). Shared by API and MCP.

use std::collections::HashMap;
use std::sync::OnceLock;
use std::sync::RwLock;
use std::time::Duration;

use open_trading_exchange::symbol_base_quote;

const COINGECKO_COINS_MARKETS: &str = "https://api.coingecko.com/api/v3/coins/markets";
const COINGECKO_PER_PAGE: &str = "250";
const COINGECKO_PAGES: u8 = 2;
const REFRESH_INTERVAL: Duration = Duration::from_hours(24);
const RETRY_BACKOFF: [Duration; 5] = [
    Duration::from_secs(15),
    Duration::from_mins(1),
    Duration::from_mins(5),
    Duration::from_mins(15),
    Duration::from_hours(1),
];

#[derive(Clone)]
struct AssetDisplayInfo {
    name: String,
    image_url: Option<String>,
}

const QUOTE_ASSET_INFO: &[(&str, &str, &str)] = &[
    (
        "USDT",
        "Tether",
        "https://assets.coingecko.com/coins/images/325/small/Tether.png",
    ),
    (
        "USDC",
        "USD Coin",
        "https://assets.coingecko.com/coins/images/6319/small/usdc.png",
    ),
    (
        "BUSD",
        "Binance USD",
        "https://assets.coingecko.com/coins/images/9576/small/BUSD.png",
    ),
    (
        "FDUSD",
        "First Digital USD",
        "https://assets.coingecko.com/coins/images/31079/small/FDUSD_icon_black.png",
    ),
    (
        "TUSD",
        "TrueUSD",
        "https://assets.coingecko.com/coins/images/3449/small/tusd.png",
    ),
    (
        "DAI",
        "Dai",
        "https://assets.coingecko.com/coins/images/9956/small/Badge_Dai.png",
    ),
    (
        "BTC",
        "Bitcoin",
        "https://assets.coingecko.com/coins/images/1/small/bitcoin.png",
    ),
    (
        "ETH",
        "Ethereum",
        "https://assets.coingecko.com/coins/images/279/small/ethereum.png",
    ),
    ("EUR", "Euro", ""),
    ("GBP", "British Pound", ""),
    ("USD", "US Dollar", ""),
];

struct AssetNamesCache {
    inner: RwLock<HashMap<String, AssetDisplayInfo>>,
}

impl AssetNamesCache {
    fn new() -> Self {
        Self {
            inner: RwLock::new(HashMap::new()),
        }
    }

    async fn refresh(&self) -> bool {
        match fetch_coingecko_markets().await {
            Ok(map) => {
                let len = map.len();
                let icons = map.values().filter(|info| info.image_url.is_some()).count();
                *self.inner.write().expect("lock poisoned") = map;
                tracing::info!(
                    count = len,
                    icons,
                    "Asset names cache refreshed from CoinGecko"
                );
                true
            }
            Err(e) => {
                tracing::warn!(error = %e, "Asset names fetch from CoinGecko failed");
                false
            }
        }
    }

    fn run_background_refresh(self: std::sync::Arc<Self>) {
        let Ok(handle) = tokio::runtime::Handle::try_current() else {
            return;
        };
        handle.spawn(async move {
            for &backoff in &RETRY_BACKOFF {
                if self.refresh().await {
                    break;
                }
                tokio::time::sleep(backoff).await;
            }
            loop {
                tokio::time::sleep(REFRESH_INTERVAL).await;
                self.refresh().await;
            }
        });
    }

    fn lookup(&self, symbol: &str) -> Option<AssetDisplayInfo> {
        let key = symbol.trim().to_uppercase();
        if key.is_empty() {
            return None;
        }
        if let Some((_, name, image)) = QUOTE_ASSET_INFO.iter().find(|(s, _, _)| *s == key) {
            return Some(AssetDisplayInfo {
                name: (*name).to_string(),
                image_url: (!image.is_empty()).then(|| (*image).to_string()),
            });
        }
        self.inner.read().expect("lock poisoned").get(&key).cloned()
    }

    fn get_base_asset_name(&self, base: &str) -> Option<String> {
        self.lookup(base).map(|info| info.name)
    }

    fn get_base_image_url(&self, base: &str) -> Option<String> {
        self.lookup(base)
            .and_then(|info| info.image_url)
            .map(normalize_coingecko_image_url)
    }
}

static CACHE: OnceLock<std::sync::Arc<AssetNamesCache>> = OnceLock::new();

fn cache() -> &'static std::sync::Arc<AssetNamesCache> {
    CACHE.get_or_init(|| {
        let c = std::sync::Arc::new(AssetNamesCache::new());
        c.clone().run_background_refresh();
        c
    })
}

#[derive(serde::Deserialize)]
struct CoinGeckoMarketItem {
    symbol: String,
    name: String,
    image: Option<String>,
}

async fn fetch_coingecko_markets()
-> Result<HashMap<String, AssetDisplayInfo>, Box<dyn std::error::Error + Send + Sync>> {
    let client = reqwest::Client::builder()
        .user_agent("OpenTrading/1.0")
        .build()?;
    let mut map = HashMap::new();
    for page in 1..=COINGECKO_PAGES {
        let resp = client
            .get(COINGECKO_COINS_MARKETS)
            .query(&[
                ("vs_currency", "usd"),
                ("order", "market_cap_desc"),
                ("per_page", COINGECKO_PER_PAGE),
                ("page", &page.to_string()),
            ])
            .send()
            .await?
            .error_for_status()?;
        let items: Vec<CoinGeckoMarketItem> = resp.json().await?;
        for coin in items {
            let key = coin.symbol.to_uppercase();
            if key.is_empty() || coin.name.is_empty() {
                continue;
            }
            map.entry(key).or_insert_with(|| AssetDisplayInfo {
                name: coin.name,
                image_url: coin
                    .image
                    .filter(|url| !url.is_empty())
                    .map(normalize_coingecko_image_url),
            });
        }
    }
    Ok(map)
}

/// Prefer assets.coingecko.com /small/ so browsers (esp. Firefox ETP) load one host.
fn normalize_coingecko_image_url(url: String) -> String {
    let trimmed = url.trim();
    if trimmed.is_empty() {
        return url;
    }
    let without_query = trimmed.split_once('?').map_or(trimmed, |(path, _)| path);
    without_query
        .replacen(
            "https://coin-images.coingecko.com/",
            "https://assets.coingecko.com/",
            1,
        )
        .replacen(
            "http://coin-images.coingecko.com/",
            "https://assets.coingecko.com/",
            1,
        )
        .replace("/large/", "/small/")
}

/// Returns (`base_asset_name`, `quote_asset_name`) for a trading symbol. Same for API and MCP; uses shared `CoinGecko` cache.
#[must_use]
pub fn asset_display_names(symbol: &str) -> (String, String) {
    let c = cache();
    let (base_sym, quote_sym) = match symbol_base_quote(symbol.trim()) {
        Some((b, q)) => (b, q),
        None => (symbol.trim().to_uppercase(), String::new()),
    };
    let base = c
        .get_base_asset_name(&base_sym)
        .unwrap_or_else(|| base_sym.clone());
    let quote = c.get_base_asset_name(&quote_sym).unwrap_or(quote_sym);
    (base, quote)
}

/// Returns a small icon URL for a base asset symbol when known from the shared cache.
#[must_use]
pub fn asset_image_url(base_symbol: &str) -> Option<String> {
    let key = base_symbol.trim().to_uppercase();
    if key.is_empty() {
        return None;
    }
    if let Some(url) = cache().get_base_image_url(&key) {
        return Some(url);
    }
    // Exchange-scaled tickers (e.g. Binance 1000PEPE → PEPE on CoinGecko).
    if let Some(stripped) = key.strip_prefix("1000")
        && !stripped.is_empty()
    {
        return cache().get_base_image_url(stripped);
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn asset_image_url_strips_1000_prefix() {
        assert_eq!(asset_image_url("1000BTC"), asset_image_url("BTC"));
    }

    #[test]
    fn normalize_coingecko_image_url_rewrites_coin_images_host() {
        let raw =
            "https://coin-images.coingecko.com/coins/images/69/large/monero_logo.png?1696501460";
        assert_eq!(
            normalize_coingecko_image_url(raw.to_string()),
            "https://assets.coingecko.com/coins/images/69/small/monero_logo.png"
        );
    }
}
