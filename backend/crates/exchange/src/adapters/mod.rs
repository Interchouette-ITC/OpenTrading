// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Per-exchange OHLC policies and static metadata.

mod binance;
mod bitget;
mod bitstamp;
mod bitunix_perpetual;
mod bitunix_spot;
mod bybit;
mod coinbase;
mod deribit;
mod htx;
mod hyperliquid;
mod kraken;
mod kucoin;
mod okx;

pub use binance::BINANCE_OHLC_POLICY;
pub use bitget::BITGET_OHLC_POLICY;
pub use bitstamp::BITSTAMP_OHLC_POLICY;
pub use bitunix_perpetual::BITUNIX_PERPETUAL_OHLC_POLICY;
pub use bitunix_spot::BITUNIX_SPOT_OHLC_POLICY;
pub use bybit::BYBIT_OHLC_POLICY;
pub use coinbase::COINBASE_OHLC_POLICY;
pub use deribit::DERIBIT_OHLC_POLICY;
pub use htx::HTX_OHLC_POLICY;
pub use hyperliquid::HYPERLIQUID_OHLC_POLICY;
pub use kraken::KRAKEN_OHLC_POLICY;
pub use kucoin::KUCOIN_OHLC_POLICY;
pub use okx::OKX_OHLC_POLICY;

pub mod meta {
    use crate::{capabilities::ExchangeCapabilities, traits::SymbolFormat};

    pub struct AdapterMeta {
        pub label: &'static str,
        pub capabilities: ExchangeCapabilities,
        pub trade_url_template: &'static str,
        pub symbol_format: SymbolFormat,
    }

    pub const BINANCE: AdapterMeta = AdapterMeta {
        label: "Binance",
        capabilities: ExchangeCapabilities::spot_cex_default(),
        trade_url_template: "https://www.binance.com/en/trade/{symbol}",
        symbol_format: SymbolFormat::Concat,
    };

    pub const KUCOIN: AdapterMeta = AdapterMeta {
        label: "Kucoin",
        capabilities: ExchangeCapabilities::spot_cex_default(),
        trade_url_template: "https://www.kucoin.com/trade/{pair}",
        symbol_format: SymbolFormat::Hyphen,
    };

    pub const COINBASE: AdapterMeta = AdapterMeta {
        label: "Coinbase",
        capabilities: ExchangeCapabilities::coinbase(),
        trade_url_template: "https://www.coinbase.com/advanced-trade/spot/{pair}",
        symbol_format: SymbolFormat::Hyphen,
    };

    pub const OKX: AdapterMeta = AdapterMeta {
        label: "OKX",
        capabilities: ExchangeCapabilities::spot_cex_default(),
        trade_url_template: "https://www.okx.com/trade-spot/{pair}",
        symbol_format: SymbolFormat::Hyphen,
    };

    pub const BYBIT: AdapterMeta = AdapterMeta {
        label: "Bybit",
        capabilities: ExchangeCapabilities::spot_cex_default(),
        trade_url_template: "https://www.bybit.com/en/trade/spot/{symbol}",
        symbol_format: SymbolFormat::Concat,
    };

    pub const KRAKEN: AdapterMeta = AdapterMeta {
        label: "Kraken",
        capabilities: ExchangeCapabilities {
            bulk_ticker_24h: false,
            native_long_period_candles: false,
            feed: ExchangeCapabilities::feed(true, true),
        },
        trade_url_template: "https://pro.kraken.com/app/trade/{pair}",
        symbol_format: SymbolFormat::Slash,
    };

    pub const BITGET: AdapterMeta = AdapterMeta {
        label: "Bitget",
        capabilities: ExchangeCapabilities::spot_cex_default(),
        trade_url_template: "https://www.bitget.com/spot/{symbol}",
        symbol_format: SymbolFormat::Concat,
    };

    pub const BITSTAMP: AdapterMeta = AdapterMeta {
        label: "Bitstamp",
        capabilities: ExchangeCapabilities::spot_cex_default(),
        trade_url_template: "https://www.bitstamp.net/market/{pair}/",
        symbol_format: SymbolFormat::LowercaseSlash,
    };

    pub const HTX: AdapterMeta = AdapterMeta {
        label: "HTX",
        capabilities: ExchangeCapabilities {
            bulk_ticker_24h: true,
            native_long_period_candles: true,
            feed: ExchangeCapabilities::feed(true, true),
        },
        trade_url_template: "https://www.htx.com/trade/{pair}?type=spot",
        symbol_format: SymbolFormat::Underscore,
    };

    pub const HYPERLIQUID: AdapterMeta = AdapterMeta {
        label: "Hyperliquid",
        capabilities: ExchangeCapabilities {
            bulk_ticker_24h: true,
            native_long_period_candles: true,
            feed: ExchangeCapabilities::feed(true, true),
        },
        trade_url_template: "https://app.hyperliquid.xyz/trade/{symbol}",
        symbol_format: SymbolFormat::Concat,
    };

    pub const DERIBIT: AdapterMeta = AdapterMeta {
        label: "Deribit",
        capabilities: ExchangeCapabilities {
            bulk_ticker_24h: true,
            native_long_period_candles: true,
            feed: ExchangeCapabilities::feed(true, true),
        },
        trade_url_template: "https://www.deribit.com/futures/{symbol}",
        symbol_format: SymbolFormat::Concat,
    };

    pub const BITUNIX_SPOT: AdapterMeta = AdapterMeta {
        label: "Bitunix Spot",
        capabilities: ExchangeCapabilities {
            bulk_ticker_24h: false,
            native_long_period_candles: true,
            feed: ExchangeCapabilities::feed(false, false),
        },
        trade_url_template: "https://www.bitunix.com/spot-trade/{symbol}",
        symbol_format: SymbolFormat::Concat,
    };

    pub const BITUNIX_PERPETUAL: AdapterMeta = AdapterMeta {
        label: "Bitunix Perpetual",
        capabilities: ExchangeCapabilities {
            bulk_ticker_24h: true,
            native_long_period_candles: true,
            feed: ExchangeCapabilities::feed(false, true),
        },
        trade_url_template: "https://www.bitunix.com/contract-trade/{symbol}",
        symbol_format: SymbolFormat::Concat,
    };
}
