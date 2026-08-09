// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Default [`MarketDataClient`] implementation for spot-only adapters without trades support.

use async_trait::async_trait;

use crate::{
    Candle, ExchangeError, MarketDataClient, MarketType, PerpetualMarketInfo, Ticker24h,
    TickerBySymbol, Trade,
};

/// Wraps a spot [`TickerBySymbol`] client with default unsupported trades.
pub struct SpotMarketDataClient<C> {
    inner: C,
}

impl<C> SpotMarketDataClient<C> {
    #[must_use]
    pub const fn new(inner: C) -> Self {
        Self { inner }
    }
}

#[async_trait]
impl<C: TickerBySymbol + Send + Sync> TickerBySymbol for SpotMarketDataClient<C> {
    async fn ticker_for_symbol(&self, symbol: &str) -> Result<Ticker24h, ExchangeError> {
        self.inner.ticker_for_symbol(symbol).await
    }

    async fn fetch_usdt_symbols(&self) -> Result<Vec<String>, ExchangeError> {
        self.inner.fetch_usdt_symbols().await
    }

    async fn fetch_ticker_24h_all(&self) -> Result<Vec<Ticker24h>, ExchangeError> {
        self.inner.fetch_ticker_24h_all().await
    }

    async fn fetch_klines(
        &self,
        symbol: &str,
        interval: &str,
        limit: u16,
    ) -> Result<Vec<Candle>, ExchangeError> {
        self.inner.fetch_klines(symbol, interval, limit).await
    }
}

#[async_trait]
impl<C: TickerBySymbol + Send + Sync> MarketDataClient for SpotMarketDataClient<C> {
    fn default_market_type(&self) -> MarketType {
        MarketType::Spot
    }

    async fn fetch_recent_trades(
        &self,
        _symbol: &str,
        _limit: u16,
    ) -> Result<Vec<Trade>, ExchangeError> {
        Err(ExchangeError::Unsupported(
            "recent trades not supported for this exchange".to_string(),
        ))
    }

    async fn fetch_perpetual_info(
        &self,
        _symbol: &str,
    ) -> Result<Option<PerpetualMarketInfo>, ExchangeError> {
        Ok(None)
    }
}
