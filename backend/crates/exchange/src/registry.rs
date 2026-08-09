// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Static registry of supported exchanges; single place to register adapters.

use std::sync::Arc;

use tokio::sync::broadcast;

use crate::{
    BinanceClient, BitgetClient, BitstampClient, BitunixPerpetualClient, BitunixSpotClient,
    BybitClient, CoinbaseClient, DeribitClient, Exchange, HtxClient, HyperliquidClient,
    KrakenClient, KucoinClient, MarketDataClient, MarketType, OkxClient, SpotMarketDataClient,
    adapters::{
        BINANCE_OHLC_POLICY, BITGET_OHLC_POLICY, BITSTAMP_OHLC_POLICY,
        BITUNIX_PERPETUAL_OHLC_POLICY, BITUNIX_SPOT_OHLC_POLICY, BYBIT_OHLC_POLICY,
        COINBASE_OHLC_POLICY, DERIBIT_OHLC_POLICY, HTX_OHLC_POLICY, HYPERLIQUID_OHLC_POLICY,
        KRAKEN_OHLC_POLICY, KUCOIN_OHLC_POLICY, OKX_OHLC_POLICY, meta,
    },
    capabilities::ExchangeCapabilities,
    feed::{
        OrderBookState, OrderBookSubscriptionRegistry, SubscriptionRegistry, TickerState,
        run_binance_depth_feed, run_binance_feed, run_bitget_feed, run_bitstamp_feed,
        run_bitunix_perpetual_feed, run_bybit_feed, run_coinbase_feed, run_deribit_feed,
        run_htx_feed, run_hyperliquid_feed, run_kraken_feed, run_kucoin_feed, run_okx_feed,
    },
    traits::{OhlcPolicy, SymbolFormat},
};

/// Identifies which WebSocket feed implementation to spawn for an exchange.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FeedRunnerKind {
    Binance,
    Kucoin,
    Coinbase,
    Okx,
    Bybit,
    Kraken,
    Bitget,
    Bitstamp,
    Htx,
    Hyperliquid,
    Deribit,
    BitunixPerpetual,
}

/// Metadata and wiring for one exchange adapter.
pub struct ExchangeDescriptor {
    pub exchange: Exchange,
    pub label: &'static str,
    pub capabilities: ExchangeCapabilities,
    /// When false, omitted from API/MCP exchange lists and no feed is spawned.
    pub enabled: bool,
    /// URL template; `{symbol}` = concat pair, `{pair}` = hyphen or slash pair.
    pub trade_url_template: &'static str,
    pub symbol_format: SymbolFormat,
    pub ohlc_policy: &'static dyn OhlcPolicy,
    pub feed_runner: Option<FeedRunnerKind>,
    pub supported_market_types: &'static [MarketType],
}

const SPOT_MARKETS: &[MarketType] = &[MarketType::Spot];
const PERPETUAL_MARKETS: &[MarketType] = &[MarketType::Perpetual];

static REGISTRY: [ExchangeDescriptor; 13] = [
    ExchangeDescriptor {
        exchange: Exchange::Binance,
        label: meta::BINANCE.label,
        capabilities: meta::BINANCE.capabilities,
        enabled: true,
        trade_url_template: meta::BINANCE.trade_url_template,
        symbol_format: meta::BINANCE.symbol_format,
        ohlc_policy: &BINANCE_OHLC_POLICY,
        feed_runner: Some(FeedRunnerKind::Binance),
        supported_market_types: SPOT_MARKETS,
    },
    ExchangeDescriptor {
        exchange: Exchange::Kucoin,
        label: meta::KUCOIN.label,
        capabilities: meta::KUCOIN.capabilities,
        enabled: true,
        trade_url_template: meta::KUCOIN.trade_url_template,
        symbol_format: meta::KUCOIN.symbol_format,
        ohlc_policy: &KUCOIN_OHLC_POLICY,
        feed_runner: Some(FeedRunnerKind::Kucoin),
        supported_market_types: SPOT_MARKETS,
    },
    ExchangeDescriptor {
        exchange: Exchange::Coinbase,
        label: meta::COINBASE.label,
        capabilities: meta::COINBASE.capabilities,
        enabled: true,
        trade_url_template: meta::COINBASE.trade_url_template,
        symbol_format: meta::COINBASE.symbol_format,
        ohlc_policy: &COINBASE_OHLC_POLICY,
        feed_runner: Some(FeedRunnerKind::Coinbase),
        supported_market_types: SPOT_MARKETS,
    },
    ExchangeDescriptor {
        exchange: Exchange::Okx,
        label: meta::OKX.label,
        capabilities: meta::OKX.capabilities,
        enabled: true,
        trade_url_template: meta::OKX.trade_url_template,
        symbol_format: meta::OKX.symbol_format,
        ohlc_policy: &OKX_OHLC_POLICY,
        feed_runner: Some(FeedRunnerKind::Okx),
        supported_market_types: SPOT_MARKETS,
    },
    ExchangeDescriptor {
        exchange: Exchange::Bybit,
        label: meta::BYBIT.label,
        capabilities: meta::BYBIT.capabilities,
        enabled: true,
        trade_url_template: meta::BYBIT.trade_url_template,
        symbol_format: meta::BYBIT.symbol_format,
        ohlc_policy: &BYBIT_OHLC_POLICY,
        feed_runner: Some(FeedRunnerKind::Bybit),
        supported_market_types: SPOT_MARKETS,
    },
    ExchangeDescriptor {
        exchange: Exchange::Kraken,
        label: meta::KRAKEN.label,
        capabilities: meta::KRAKEN.capabilities,
        enabled: true,
        trade_url_template: meta::KRAKEN.trade_url_template,
        symbol_format: meta::KRAKEN.symbol_format,
        ohlc_policy: &KRAKEN_OHLC_POLICY,
        feed_runner: Some(FeedRunnerKind::Kraken),
        supported_market_types: SPOT_MARKETS,
    },
    ExchangeDescriptor {
        exchange: Exchange::Bitget,
        label: meta::BITGET.label,
        capabilities: meta::BITGET.capabilities,
        enabled: true,
        trade_url_template: meta::BITGET.trade_url_template,
        symbol_format: meta::BITGET.symbol_format,
        ohlc_policy: &BITGET_OHLC_POLICY,
        feed_runner: Some(FeedRunnerKind::Bitget),
        supported_market_types: SPOT_MARKETS,
    },
    ExchangeDescriptor {
        exchange: Exchange::Bitstamp,
        label: meta::BITSTAMP.label,
        capabilities: meta::BITSTAMP.capabilities,
        enabled: true,
        trade_url_template: meta::BITSTAMP.trade_url_template,
        symbol_format: meta::BITSTAMP.symbol_format,
        ohlc_policy: &BITSTAMP_OHLC_POLICY,
        feed_runner: Some(FeedRunnerKind::Bitstamp),
        supported_market_types: SPOT_MARKETS,
    },
    ExchangeDescriptor {
        exchange: Exchange::Htx,
        label: meta::HTX.label,
        capabilities: meta::HTX.capabilities,
        enabled: true,
        trade_url_template: meta::HTX.trade_url_template,
        symbol_format: meta::HTX.symbol_format,
        ohlc_policy: &HTX_OHLC_POLICY,
        feed_runner: Some(FeedRunnerKind::Htx),
        supported_market_types: SPOT_MARKETS,
    },
    ExchangeDescriptor {
        exchange: Exchange::Hyperliquid,
        label: meta::HYPERLIQUID.label,
        capabilities: meta::HYPERLIQUID.capabilities,
        enabled: true,
        trade_url_template: meta::HYPERLIQUID.trade_url_template,
        symbol_format: meta::HYPERLIQUID.symbol_format,
        ohlc_policy: &HYPERLIQUID_OHLC_POLICY,
        feed_runner: Some(FeedRunnerKind::Hyperliquid),
        supported_market_types: PERPETUAL_MARKETS,
    },
    ExchangeDescriptor {
        exchange: Exchange::Deribit,
        label: meta::DERIBIT.label,
        capabilities: meta::DERIBIT.capabilities,
        enabled: true,
        trade_url_template: meta::DERIBIT.trade_url_template,
        symbol_format: meta::DERIBIT.symbol_format,
        ohlc_policy: &DERIBIT_OHLC_POLICY,
        feed_runner: Some(FeedRunnerKind::Deribit),
        supported_market_types: PERPETUAL_MARKETS,
    },
    ExchangeDescriptor {
        exchange: Exchange::BitunixPerpetual,
        label: meta::BITUNIX_PERPETUAL.label,
        capabilities: meta::BITUNIX_PERPETUAL.capabilities,
        enabled: true,
        trade_url_template: meta::BITUNIX_PERPETUAL.trade_url_template,
        symbol_format: meta::BITUNIX_PERPETUAL.symbol_format,
        ohlc_policy: &BITUNIX_PERPETUAL_OHLC_POLICY,
        feed_runner: Some(FeedRunnerKind::BitunixPerpetual),
        supported_market_types: PERPETUAL_MARKETS,
    },
    ExchangeDescriptor {
        exchange: Exchange::BitunixSpot,
        label: meta::BITUNIX_SPOT.label,
        capabilities: meta::BITUNIX_SPOT.capabilities,
        enabled: false,
        trade_url_template: meta::BITUNIX_SPOT.trade_url_template,
        symbol_format: meta::BITUNIX_SPOT.symbol_format,
        ohlc_policy: &BITUNIX_SPOT_OHLC_POLICY,
        feed_runner: None,
        supported_market_types: SPOT_MARKETS,
    },
];

/// Returns enabled exchange descriptors exposed to API/MCP clients.
pub fn enabled_descriptors() -> impl Iterator<Item = &'static ExchangeDescriptor> {
    all_descriptors()
        .iter()
        .filter(|descriptor| descriptor.enabled)
}

/// Returns all registered exchange descriptors in stable id order.
#[must_use]
pub fn all_descriptors() -> &'static [ExchangeDescriptor] {
    &REGISTRY
}

/// Looks up a descriptor by exchange id.
#[must_use]
pub fn descriptor_for(id: Exchange) -> Option<&'static ExchangeDescriptor> {
    REGISTRY.iter().find(|d| d.exchange == id)
}

/// Looks up a descriptor by numeric exchange id.
#[must_use]
pub fn descriptor_for_id(exchange_id: u64) -> Option<&'static ExchangeDescriptor> {
    Exchange::from_id(exchange_id).and_then(descriptor_for)
}

/// Returns a market-data client for the given exchange.
#[must_use]
pub fn market_data_client(exchange: Exchange) -> Arc<dyn MarketDataClient> {
    match exchange {
        Exchange::Binance => Arc::new(BinanceClient::new()),
        Exchange::Kucoin => Arc::new(SpotMarketDataClient::new(KucoinClient::new())),
        Exchange::Coinbase => Arc::new(CoinbaseClient::new()),
        Exchange::Okx => Arc::new(SpotMarketDataClient::new(OkxClient::new())),
        Exchange::Bybit => Arc::new(SpotMarketDataClient::new(BybitClient::new())),
        Exchange::Kraken => Arc::new(SpotMarketDataClient::new(KrakenClient::new())),
        Exchange::Bitget => Arc::new(SpotMarketDataClient::new(BitgetClient::new())),
        Exchange::Bitstamp => Arc::new(BitstampClient::new()),
        Exchange::Htx => Arc::new(SpotMarketDataClient::new(HtxClient::new())),
        Exchange::Hyperliquid => Arc::new(HyperliquidClient::new()),
        Exchange::Deribit => Arc::new(DeribitClient::new()),
        Exchange::BitunixSpot => Arc::new(BitunixSpotClient::new()),
        Exchange::BitunixPerpetual => Arc::new(BitunixPerpetualClient::new()),
    }
}

/// Shared inputs for spawning one exchange WebSocket feed task.
struct FeedSpawnContext {
    state: TickerState,
    order_book_state: OrderBookState,
    registry: Arc<SubscriptionRegistry>,
    order_book_registry: Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: broadcast::Sender<(String, u64)>,
}

fn spawn_feed_task<F, Fut>(ctx: FeedSpawnContext, run: F)
where
    F: FnOnce(
            TickerState,
            OrderBookState,
            Arc<SubscriptionRegistry>,
            Arc<OrderBookSubscriptionRegistry>,
            u64,
            broadcast::Sender<(String, u64)>,
        ) -> Fut
        + Send
        + 'static,
    Fut: std::future::Future<Output = ()> + Send + 'static,
{
    let FeedSpawnContext {
        state,
        order_book_state,
        registry,
        order_book_registry,
        exchange_id,
        tick_tx,
    } = ctx;
    tokio::spawn(async move {
        run(
            state,
            order_book_state,
            registry,
            order_book_registry,
            exchange_id,
            tick_tx,
        )
        .await;
    });
}

fn spawn_spot_order_book_feed_group_a(kind: FeedRunnerKind, ctx: FeedSpawnContext) {
    match kind {
        FeedRunnerKind::Coinbase => spawn_feed_task(ctx, run_coinbase_feed),
        FeedRunnerKind::Kucoin => spawn_feed_task(ctx, run_kucoin_feed),
        FeedRunnerKind::Okx => spawn_feed_task(ctx, run_okx_feed),
        FeedRunnerKind::Bybit => spawn_feed_task(ctx, run_bybit_feed),
        _ => {}
    }
}

fn spawn_spot_order_book_feed_group_b(kind: FeedRunnerKind, ctx: FeedSpawnContext) {
    match kind {
        FeedRunnerKind::Kraken => spawn_feed_task(ctx, run_kraken_feed),
        FeedRunnerKind::Bitget => spawn_feed_task(ctx, run_bitget_feed),
        FeedRunnerKind::Bitstamp => spawn_feed_task(ctx, run_bitstamp_feed),
        FeedRunnerKind::Htx => spawn_feed_task(ctx, run_htx_feed),
        _ => {}
    }
}

fn spawn_perpetual_order_book_feed(kind: FeedRunnerKind, ctx: FeedSpawnContext) {
    match kind {
        FeedRunnerKind::Hyperliquid => spawn_feed_task(ctx, run_hyperliquid_feed),
        FeedRunnerKind::Deribit => spawn_feed_task(ctx, run_deribit_feed),
        FeedRunnerKind::BitunixPerpetual => spawn_feed_task(ctx, run_bitunix_perpetual_feed),
        _ => {}
    }
}

/// Spawns the WebSocket feed task for a descriptor, when configured.
pub fn spawn_feed(
    kind: FeedRunnerKind,
    state: TickerState,
    order_book_state: OrderBookState,
    registry: Arc<SubscriptionRegistry>,
    order_book_registry: Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: broadcast::Sender<(String, u64)>,
) {
    let ctx = FeedSpawnContext {
        state,
        order_book_state,
        registry,
        order_book_registry,
        exchange_id,
        tick_tx,
    };
    match kind {
        FeedRunnerKind::Coinbase
        | FeedRunnerKind::Kucoin
        | FeedRunnerKind::Okx
        | FeedRunnerKind::Bybit => spawn_spot_order_book_feed_group_a(kind, ctx),
        FeedRunnerKind::Kraken
        | FeedRunnerKind::Bitget
        | FeedRunnerKind::Bitstamp
        | FeedRunnerKind::Htx => spawn_spot_order_book_feed_group_b(kind, ctx),
        FeedRunnerKind::Hyperliquid
        | FeedRunnerKind::Deribit
        | FeedRunnerKind::BitunixPerpetual => spawn_perpetual_order_book_feed(kind, ctx),
        FeedRunnerKind::Binance => {
            let FeedSpawnContext {
                state,
                registry,
                exchange_id,
                tick_tx,
                ..
            } = ctx;
            tokio::spawn(async move {
                run_binance_feed(state, registry, exchange_id, tick_tx).await;
            });
        }
    }
}

/// Spawns feeds for every registered exchange that has a feed runner.
pub fn spawn_all_feeds(
    ticker_state: &Arc<TickerState>,
    order_book_state: &Arc<OrderBookState>,
    subscription_registry: &Arc<SubscriptionRegistry>,
    order_book_registry: &Arc<OrderBookSubscriptionRegistry>,
    tick_tx: &broadcast::Sender<(String, u64)>,
) {
    for desc in all_descriptors() {
        let Some(kind) = desc.feed_runner else {
            continue;
        };
        spawn_feed(
            kind,
            ticker_state.as_ref().clone(),
            order_book_state.as_ref().clone(),
            Arc::clone(subscription_registry),
            Arc::clone(order_book_registry),
            desc.exchange as u64,
            tick_tx.clone(),
        );
    }
    spawn_order_book_feeds(order_book_state, subscription_registry, order_book_registry);
}

/// Spawns spot depth feeds that merge watchlist and panel symbol sets.
pub fn spawn_order_book_feeds(
    order_book_state: &Arc<OrderBookState>,
    subscription_registry: &Arc<SubscriptionRegistry>,
    order_book_registry: &Arc<OrderBookSubscriptionRegistry>,
) {
    let order_book_state_binance = Arc::clone(order_book_state);
    let watchlist_registry_binance = Arc::clone(subscription_registry);
    let order_book_registry_binance = Arc::clone(order_book_registry);
    let binance_exchange_id = Exchange::Binance as u64;
    tokio::spawn(async move {
        run_binance_depth_feed(
            order_book_state_binance.as_ref().clone(),
            watchlist_registry_binance,
            order_book_registry_binance,
            binance_exchange_id,
        )
        .await;
    });
}

#[cfg(test)]
mod tests {
    use super::{all_descriptors, descriptor_for, descriptor_for_id};
    use crate::Exchange;
    use crate::traits::{OhlcFetchStrategy, SymbolFormat};

    #[test]
    fn registry_has_thirteen_exchanges_in_order() {
        let all = all_descriptors();
        assert_eq!(all.len(), 13);
        assert_eq!(all[0].exchange, Exchange::Binance);
        assert_eq!(all[1].exchange, Exchange::Kucoin);
        assert_eq!(all[2].exchange, Exchange::Coinbase);
        assert_eq!(all[3].exchange, Exchange::Okx);
        assert_eq!(all[4].exchange, Exchange::Bybit);
        assert_eq!(all[5].exchange, Exchange::Kraken);
        assert_eq!(all[6].exchange, Exchange::Bitget);
        assert_eq!(all[7].exchange, Exchange::Bitstamp);
        assert_eq!(all[8].exchange, Exchange::Htx);
        assert_eq!(all[9].exchange, Exchange::Hyperliquid);
        assert_eq!(all[10].exchange, Exchange::Deribit);
        assert_eq!(all[11].exchange, Exchange::BitunixPerpetual);
        assert_eq!(all[12].exchange, Exchange::BitunixSpot);
    }

    #[test]
    fn descriptor_lookup_by_id() {
        let binance = descriptor_for_id(1).expect("binance");
        assert_eq!(binance.label, "Binance");
        assert!(binance.trade_url_template.contains("binance.com"));
        let kraken = descriptor_for_id(6).expect("kraken");
        assert_eq!(kraken.symbol_format, SymbolFormat::Slash);
        assert!(descriptor_for_id(99).is_none());
    }

    #[test]
    fn coinbase_ohlc_policy_aggregates_long_periods() {
        let coinbase = descriptor_for(Exchange::Coinbase).expect("coinbase");
        assert!(coinbase.ohlc_policy.unsupported_intervals().contains(&"8h"));
        assert!(matches!(
            coinbase.ohlc_policy.fetch_strategy("3M"),
            OhlcFetchStrategy::Aggregate { .. }
        ));
        assert!(matches!(
            coinbase.ohlc_policy.fetch_strategy("1w"),
            OhlcFetchStrategy::Aggregate { .. }
        ));
    }

    #[test]
    fn binance_ohlc_policy_direct_for_daily() {
        let binance = descriptor_for(Exchange::Binance).expect("binance");
        assert!(matches!(
            binance.ohlc_policy.fetch_strategy("1d"),
            OhlcFetchStrategy::Direct
        ));
    }

    #[test]
    fn bybit_ohlc_policy_aggregates_3m() {
        let bybit = descriptor_for(Exchange::Bybit).expect("bybit");
        assert!(matches!(
            bybit.ohlc_policy.fetch_strategy("3M"),
            OhlcFetchStrategy::Aggregate { .. }
        ));
    }

    #[test]
    fn deribit_ohlc_policy_aggregates_long_periods_from_daily() {
        let deribit = descriptor_for(Exchange::Deribit).expect("deribit");
        assert!(deribit.ohlc_policy.unsupported_intervals().contains(&"8h"));
        let strategy = deribit.ohlc_policy.fetch_strategy("4h");
        assert!(matches!(
            strategy,
            OhlcFetchStrategy::Aggregate {
                base_interval: "1h",
                group_size: 4,
            }
        ));
        for interval in ["1w", "1M", "3M"] {
            let strategy = deribit.ohlc_policy.fetch_strategy(interval);
            assert!(
                matches!(
                    strategy,
                    OhlcFetchStrategy::Aggregate {
                        base_interval: "1d",
                        ..
                    }
                ),
                "interval {interval}"
            );
        }
        assert!(matches!(
            deribit.ohlc_policy.fetch_strategy("1d"),
            OhlcFetchStrategy::Direct
        ));
    }

    #[test]
    fn every_descriptor_exposes_order_book_depth() {
        for desc in all_descriptors() {
            if desc.exchange == Exchange::BitunixSpot {
                assert!(
                    !desc.capabilities.feed.order_book,
                    "Bitunix Spot depth requires signed WS-RPC; no public push channel"
                );
                continue;
            }
            assert!(
                desc.capabilities.feed.order_book,
                "{} should expose order book depth",
                desc.label
            );
        }
    }

    #[test]
    fn every_descriptor_has_feed_runner() {
        for desc in all_descriptors() {
            if !desc.enabled {
                assert!(
                    desc.feed_runner.is_none(),
                    "disabled exchange should not spawn a feed: {}",
                    desc.label
                );
                continue;
            }
            assert!(
                desc.feed_runner.is_some(),
                "missing feed for {}",
                desc.label
            );
        }
    }

    /// Full interval matrix: native wire call vs aggregation vs excluded.
    #[test]
    fn ohlc_interval_matrix_all_exchanges() {
        use crate::ohlc_expectations::{OhlcDelivery, expected_ohlc_delivery};
        use crate::traits::ALL_CANONICAL_OHLC_INTERVALS;

        for desc in all_descriptors() {
            for interval in ALL_CANONICAL_OHLC_INTERVALS {
                let expected = expected_ohlc_delivery(desc.exchange, interval);
                let unsupported = desc.ohlc_policy.unsupported_intervals().contains(interval);
                let strategy = desc.ohlc_policy.fetch_strategy(interval);

                match expected {
                    OhlcDelivery::Excluded => {
                        assert!(unsupported, "{} {interval}: expected excluded", desc.label);
                    }
                    OhlcDelivery::Native => {
                        assert!(
                            !unsupported,
                            "{} {interval}: expected supported native",
                            desc.label
                        );
                        assert_eq!(
                            strategy,
                            OhlcFetchStrategy::Direct,
                            "{} {interval}",
                            desc.label
                        );
                    }
                    OhlcDelivery::Aggregate { base, group } => {
                        assert!(
                            !unsupported,
                            "{} {interval}: expected supported aggregated",
                            desc.label
                        );
                        assert_eq!(
                            strategy,
                            OhlcFetchStrategy::Aggregate {
                                base_interval: base,
                                group_size: group,
                            },
                            "{} {interval}",
                            desc.label
                        );
                    }
                }
            }
        }
    }
}
