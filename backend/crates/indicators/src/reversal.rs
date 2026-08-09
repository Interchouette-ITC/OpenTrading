// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Candle reversal heuristics on OHLCV bars (no look-ahead).

use crate::Ohlcv;

/// Detected reversal shape on a single bar.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ReversalKind {
    BullishEngulfing,
    BearishEngulfing,
    Hammer,
    ShootingStar,
    Doji,
}

/// Which pattern families to evaluate (matches alert UI toggles).
#[derive(Debug, Clone, Copy, Default)]
pub struct ReversalPatternFlags {
    pub engulfing: bool,
    pub hammer: bool,
    pub doji: bool,
}

const DOJI_BODY_MAX_RATIO: f64 = 0.1;
const HAMMER_BODY_MAX_RATIO: f64 = 0.35;
const HAMMER_WICK_BODY_MIN: f64 = 2.0;

fn body(c: Ohlcv) -> f64 {
    (c.close - c.open).abs()
}

fn is_bull(c: Ohlcv) -> bool {
    c.close > c.open
}

fn is_bear(c: Ohlcv) -> bool {
    c.close < c.open
}

fn range(c: Ohlcv) -> f64 {
    (c.high - c.low).max(0.0)
}

fn is_doji(c: Ohlcv) -> bool {
    let r = range(c);
    if r <= f64::EPSILON {
        return true;
    }
    body(c) / r <= DOJI_BODY_MAX_RATIO
}

fn is_bullish_engulfing(prev: Ohlcv, curr: Ohlcv) -> bool {
    if !is_bear(prev) || !is_bull(curr) {
        return false;
    }
    let prev_body_low = prev.open.min(prev.close);
    let prev_body_high = prev.open.max(prev.close);
    let curr_body_low = curr.open.min(curr.close);
    let curr_body_high = curr.open.max(curr.close);
    curr_body_low <= prev_body_low && curr_body_high >= prev_body_high
}

fn is_bearish_engulfing(prev: Ohlcv, curr: Ohlcv) -> bool {
    if !is_bull(prev) || !is_bear(curr) {
        return false;
    }
    let prev_body_low = prev.open.min(prev.close);
    let prev_body_high = prev.open.max(prev.close);
    let curr_body_low = curr.open.min(curr.close);
    let curr_body_high = curr.open.max(curr.close);
    curr_body_low <= prev_body_low && curr_body_high >= prev_body_high
}

fn wick_parts(c: Ohlcv) -> (f64, f64, f64) {
    let b = body(c);
    let body_top = c.open.max(c.close);
    let body_bottom = c.open.min(c.close);
    let upper = c.high - body_top;
    let lower = body_bottom - c.low;
    (b, lower.max(0.0), upper.max(0.0))
}

fn is_hammer(c: Ohlcv) -> bool {
    let r = range(c);
    if r <= f64::EPSILON {
        return false;
    }
    let (b, lower, upper) = wick_parts(c);
    if b / r > HAMMER_BODY_MAX_RATIO {
        return false;
    }
    lower >= HAMMER_WICK_BODY_MIN * b.max(r * 0.05) && upper <= b.max(r * 0.05)
}

fn is_shooting_star(c: Ohlcv) -> bool {
    let r = range(c);
    if r <= f64::EPSILON {
        return false;
    }
    let (b, lower, upper) = wick_parts(c);
    if b / r > HAMMER_BODY_MAX_RATIO {
        return false;
    }
    upper >= HAMMER_WICK_BODY_MIN * b.max(r * 0.05) && lower <= b.max(r * 0.05)
}

/// Returns the highest-priority reversal on bar `index` when flags match.
#[must_use]
pub fn detect_reversal_at(
    candles: &[Ohlcv],
    index: usize,
    flags: ReversalPatternFlags,
) -> Option<ReversalKind> {
    if index >= candles.len() {
        return None;
    }
    let curr = candles[index];

    if flags.engulfing && index > 0 {
        let prev = candles[index - 1];
        if is_bullish_engulfing(prev, curr) {
            return Some(ReversalKind::BullishEngulfing);
        }
        if is_bearish_engulfing(prev, curr) {
            return Some(ReversalKind::BearishEngulfing);
        }
    }

    if flags.hammer {
        if is_hammer(curr) {
            return Some(ReversalKind::Hammer);
        }
        if is_shooting_star(curr) {
            return Some(ReversalKind::ShootingStar);
        }
    }

    if flags.doji && is_doji(curr) {
        return Some(ReversalKind::Doji);
    }

    None
}

/// Stable u8 code for WASM/TS: 0 none, 1 bull engulf, 2 bear engulf, 3 hammer, 4 shooting star, 5 doji.
#[must_use]
pub const fn reversal_kind_code(kind: ReversalKind) -> u8 {
    match kind {
        ReversalKind::BullishEngulfing => 1,
        ReversalKind::BearishEngulfing => 2,
        ReversalKind::Hammer => 3,
        ReversalKind::ShootingStar => 4,
        ReversalKind::Doji => 5,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn c(open: f64, high: f64, low: f64, close: f64) -> Ohlcv {
        Ohlcv::new(open, high, low, close, 1.0)
    }

    #[test]
    fn bullish_engulfing_detected() {
        let candles = vec![c(10.0, 10.5, 9.0, 9.5), c(9.4, 11.0, 9.2, 10.8)];
        let kind = detect_reversal_at(
            &candles,
            1,
            ReversalPatternFlags {
                engulfing: true,
                hammer: false,
                doji: false,
            },
        );
        assert_eq!(kind, Some(ReversalKind::BullishEngulfing));
    }

    #[test]
    fn bearish_engulfing_detected() {
        let candles = vec![c(9.0, 10.0, 8.8, 9.8), c(9.9, 10.0, 8.0, 8.2)];
        let kind = detect_reversal_at(
            &candles,
            1,
            ReversalPatternFlags {
                engulfing: true,
                hammer: false,
                doji: false,
            },
        );
        assert_eq!(kind, Some(ReversalKind::BearishEngulfing));
    }

    #[test]
    fn hammer_detected() {
        let candles = vec![c(10.0, 10.2, 8.0, 10.1)];
        let kind = detect_reversal_at(
            &candles,
            0,
            ReversalPatternFlags {
                engulfing: false,
                hammer: true,
                doji: false,
            },
        );
        assert_eq!(kind, Some(ReversalKind::Hammer));
    }

    #[test]
    fn doji_detected() {
        let candles = vec![c(10.0, 10.5, 9.5, 10.02)];
        let kind = detect_reversal_at(
            &candles,
            0,
            ReversalPatternFlags {
                engulfing: false,
                hammer: false,
                doji: true,
            },
        );
        assert_eq!(kind, Some(ReversalKind::Doji));
    }
}
