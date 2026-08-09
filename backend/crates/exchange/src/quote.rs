// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Settlement / quote currencies for symbol parsing and market browse defaults.

use std::fmt;

/// Quote currency code (wire/API uppercase).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum QuoteCurrency {
    Usdt,
    Usdc,
    Busd,
    Fdusd,
    Tusd,
    Usdd,
    Usdp,
    Dai,
    Frax,
    Btc,
    Eth,
    Bnb,
    Eur,
    Gbp,
    Aud,
    Usd,
}

impl QuoteCurrency {
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Usdt => "USDT",
            Self::Usdc => "USDC",
            Self::Busd => "BUSD",
            Self::Fdusd => "FDUSD",
            Self::Tusd => "TUSD",
            Self::Usdd => "USDD",
            Self::Usdp => "USDP",
            Self::Dai => "DAI",
            Self::Frax => "FRAX",
            Self::Btc => "BTC",
            Self::Eth => "ETH",
            Self::Bnb => "BNB",
            Self::Eur => "EUR",
            Self::Gbp => "GBP",
            Self::Aud => "AUD",
            Self::Usd => "USD",
        }
    }

    pub const SPOT_DEFAULT: Self = Self::Usdt;
    pub const PERPETUAL_DEFAULT: Self = Self::Usd;

    pub const POPULAR_WARMUP: &[Self] = &[Self::Usdt, Self::Usd];
    pub const PICKER_PERPETUAL: &[Self] = &[Self::Usd, Self::Usdc];
    pub const PICKER_PRIMARY: &[Self] = &[
        Self::Usdt,
        Self::Usdc,
        Self::Usd,
        Self::Btc,
        Self::Eth,
        Self::Eur,
        Self::Gbp,
        Self::Bnb,
    ];

    /// Longest-first order for stripping quote suffixes from symbols.
    pub const PARSE_ORDER: &[Self] = &[
        Self::Usdt,
        Self::Usdc,
        Self::Busd,
        Self::Fdusd,
        Self::Tusd,
        Self::Usdd,
        Self::Usdp,
        Self::Dai,
        Self::Frax,
        Self::Btc,
        Self::Eth,
        Self::Bnb,
        Self::Eur,
        Self::Gbp,
        Self::Aud,
        Self::Usd,
    ];

    #[must_use]
    pub fn parse(value: &str) -> Option<Self> {
        match value.trim().to_uppercase().as_str() {
            "USDT" => Some(Self::Usdt),
            "USDC" => Some(Self::Usdc),
            "BUSD" => Some(Self::Busd),
            "FDUSD" => Some(Self::Fdusd),
            "TUSD" => Some(Self::Tusd),
            "USDD" => Some(Self::Usdd),
            "USDP" => Some(Self::Usdp),
            "DAI" => Some(Self::Dai),
            "FRAX" => Some(Self::Frax),
            "BTC" => Some(Self::Btc),
            "ETH" => Some(Self::Eth),
            "BNB" => Some(Self::Bnb),
            "EUR" => Some(Self::Eur),
            "GBP" => Some(Self::Gbp),
            "AUD" => Some(Self::Aud),
            "USD" => Some(Self::Usd),
            _ => None,
        }
    }
}

impl fmt::Display for QuoteCurrency {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

/// Quote suffix strings for symbol parsing (longest first).
pub const QUOTE_SUFFIXES: &[&str] = &[
    QuoteCurrency::Usdt.as_str(),
    QuoteCurrency::Usdc.as_str(),
    QuoteCurrency::Busd.as_str(),
    QuoteCurrency::Fdusd.as_str(),
    QuoteCurrency::Tusd.as_str(),
    QuoteCurrency::Usdd.as_str(),
    QuoteCurrency::Usdp.as_str(),
    QuoteCurrency::Dai.as_str(),
    QuoteCurrency::Frax.as_str(),
    QuoteCurrency::Btc.as_str(),
    QuoteCurrency::Eth.as_str(),
    QuoteCurrency::Bnb.as_str(),
    QuoteCurrency::Eur.as_str(),
    QuoteCurrency::Gbp.as_str(),
    QuoteCurrency::Aud.as_str(),
    QuoteCurrency::Usd.as_str(),
];

#[cfg(test)]
mod tests {
    use super::QuoteCurrency;

    #[test]
    fn spot_default_is_usdt() {
        assert_eq!(QuoteCurrency::SPOT_DEFAULT, QuoteCurrency::Usdt);
    }

    #[test]
    fn perpetual_default_is_usd() {
        assert_eq!(QuoteCurrency::PERPETUAL_DEFAULT, QuoteCurrency::Usd);
    }

    #[test]
    fn parse_round_trip() {
        assert_eq!(QuoteCurrency::parse("usdt"), Some(QuoteCurrency::Usdt));
        assert_eq!(QuoteCurrency::parse("USD"), Some(QuoteCurrency::Usd));
        assert_eq!(QuoteCurrency::parse("xxx"), None);
    }
}
