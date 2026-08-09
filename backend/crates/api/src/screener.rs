// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Optional `tvscreener` (tvscreener-rs) library gate.
//!
//! Enable with `cargo build -p open-trading-api --features screener`.
//! Default builds leave this feature off.

/// Whether this binary/lib was compiled with `--features screener`.
#[must_use]
pub const fn enabled() -> bool {
    cfg!(feature = "screener")
}

#[cfg(feature = "screener")]
mod linked {
    //! Helpers available when the `tvscreener` path dependency is linked.

    /// Lists tvscreener field preset names (smoke that the path dependency links).
    #[must_use]
    pub fn list_presets() -> Vec<String> {
        tvscreener::field::list_presets()
    }
}

#[cfg(feature = "screener")]
pub use linked::list_presets;

#[cfg(test)]
mod tests {
    #[test]
    fn enabled_matches_feature_cfg() {
        assert_eq!(super::enabled(), cfg!(feature = "screener"));
    }

    #[cfg(feature = "screener")]
    #[test]
    fn presets_non_empty_when_linked() {
        assert_ne!(super::list_presets().len(), 0);
    }
}
