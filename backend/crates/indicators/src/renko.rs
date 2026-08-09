// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! ATR-based Renko brick construction from OHLCV source candles.
//!
//! Box size is the ATR at the first valid bar and stays fixed.
//! Reversal prints the confirming brick one step beyond the prior body (2× move),
//! so opposite-color bricks never share the same price band.

use crate::{Ohlcv, atr};

/// One Renko brick with OHLC, direction, and index of the source candle that completed it.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct RenkoBrick {
    pub open: f64,
    pub high: f64,
    pub low: f64,
    pub close: f64,
    pub source_index: usize,
    pub up: bool,
}

struct RenkoState {
    brick_size: f64,
    /// Close of the last completed brick (top if up, bottom if down).
    last_close: f64,
    /// 0 = undecided, 1 = up, -1 = down.
    direction: i8,
}

impl RenkoState {
    fn new(brick_size: f64, seed_close: f64) -> Self {
        let last_close = (seed_close / brick_size).floor() * brick_size;
        Self {
            brick_size,
            last_close,
            direction: 0,
        }
    }

    /// Up brick. `wick_high` may extend above the body (residual only).
    fn push_up_brick(&mut self, bricks: &mut Vec<RenkoBrick>, source_index: usize, wick_high: f64) {
        let open = self.last_close;
        let close = open + self.brick_size;
        bricks.push(RenkoBrick {
            open,
            high: close.max(wick_high),
            low: open,
            close,
            source_index,
            up: true,
        });
        self.last_close = close;
        self.direction = 1;
    }

    /// Down brick. `wick_low` may extend below the body (residual only).
    fn push_down_brick(
        &mut self,
        bricks: &mut Vec<RenkoBrick>,
        source_index: usize,
        wick_low: f64,
    ) {
        let open = self.last_close;
        let close = open - self.brick_size;
        bricks.push(RenkoBrick {
            open,
            high: open,
            low: close.min(wick_low),
            close,
            source_index,
            up: false,
        });
        self.last_close = close;
        self.direction = -1;
    }

    /// Wick for a brick in a multi-brick run from one extreme: body only until the last.
    fn up_wick(next_close: f64, price: f64, brick_size: f64) -> f64 {
        if price < next_close + brick_size {
            price
        } else {
            next_close
        }
    }

    fn down_wick(next_close: f64, price: f64, brick_size: f64) -> f64 {
        if price > next_close - brick_size {
            price
        } else {
            next_close
        }
    }

    fn process_price(&mut self, bricks: &mut Vec<RenkoBrick>, source_index: usize, price: f64) {
        if self.direction >= 0 {
            loop {
                let next_close = self.last_close + self.brick_size;
                if price < next_close {
                    break;
                }
                let wick = Self::up_wick(next_close, price, self.brick_size);
                self.push_up_brick(bricks, source_index, wick);
            }
            // 2× reversal: skip the threshold step; paint the confirming brick one band lower.
            let reversal_down = 2.0f64.mul_add(-self.brick_size, self.last_close);
            if self.direction == 1 && price <= reversal_down {
                self.last_close -= self.brick_size;
                let next_close = self.last_close - self.brick_size;
                let wick = Self::down_wick(next_close, price, self.brick_size);
                self.push_down_brick(bricks, source_index, wick);
                loop {
                    let next_close = self.last_close - self.brick_size;
                    if price > next_close {
                        break;
                    }
                    let wick = Self::down_wick(next_close, price, self.brick_size);
                    self.push_down_brick(bricks, source_index, wick);
                }
            }
        }
        if self.direction <= 0 {
            loop {
                let next_close = self.last_close - self.brick_size;
                if price > next_close {
                    break;
                }
                let wick = Self::down_wick(next_close, price, self.brick_size);
                self.push_down_brick(bricks, source_index, wick);
            }
            // 2× reversal: skip the threshold step; paint the confirming brick one band higher.
            let reversal_up = 2.0f64.mul_add(self.brick_size, self.last_close);
            if self.direction == -1 && price >= reversal_up {
                self.last_close += self.brick_size;
                let next_close = self.last_close + self.brick_size;
                let wick = Self::up_wick(next_close, price, self.brick_size);
                self.push_up_brick(bricks, source_index, wick);
                loop {
                    let next_close = self.last_close + self.brick_size;
                    if price < next_close {
                        break;
                    }
                    let wick = Self::up_wick(next_close, price, self.brick_size);
                    self.push_up_brick(bricks, source_index, wick);
                }
            }
        }
    }
}

/// Builds Renko bricks using a fixed ATR(`atr_period`) box size from the first valid ATR bar.
#[must_use]
pub fn renko_atr(ohlcv: &[Ohlcv], atr_period: usize) -> Vec<RenkoBrick> {
    if atr_period == 0 || ohlcv.len() < atr_period {
        return Vec::new();
    }

    let highs: Vec<f64> = ohlcv.iter().map(|c| c.high).collect();
    let lows: Vec<f64> = ohlcv.iter().map(|c| c.low).collect();
    let closes: Vec<f64> = ohlcv.iter().map(|c| c.close).collect();
    let atr_values = atr(&highs, &lows, &closes, atr_period);

    let first_atr_idx = atr_period.saturating_sub(1);
    let brick_size = atr_values[first_atr_idx];
    if brick_size <= 0.0 || !brick_size.is_finite() {
        return Vec::new();
    }

    renko_box(ohlcv, brick_size, first_atr_idx)
}

/// Builds Renko bricks with a fixed box size, starting at `start_index`.
#[must_use]
pub fn renko_box(ohlcv: &[Ohlcv], brick_size: f64, start_index: usize) -> Vec<RenkoBrick> {
    if brick_size <= 0.0 || !brick_size.is_finite() || ohlcv.is_empty() {
        return Vec::new();
    }
    let start = start_index.min(ohlcv.len().saturating_sub(1));
    let seed = ohlcv[start].close;
    if !seed.is_finite() {
        return Vec::new();
    }

    let mut state = RenkoState::new(brick_size, seed);
    let mut bricks = Vec::new();

    for (i, candle) in ohlcv.iter().enumerate().skip(start) {
        let prices = if state.direction >= 0 {
            [candle.high, candle.low]
        } else {
            [candle.low, candle.high]
        };
        for price in prices {
            state.process_price(&mut bricks, i, price);
        }
    }

    bricks
}

#[cfg(test)]
mod tests {
    use super::*;

    fn candle(open: f64, high: f64, low: f64, close: f64) -> Ohlcv {
        Ohlcv::new(open, high, low, close, 1.0)
    }

    #[test]
    fn renko_atr_empty() {
        assert_eq!(renko_atr(&[], 14), Vec::new());
    }

    #[test]
    fn renko_atr_short_input() {
        let data: Vec<Ohlcv> = (0..10)
            .map(|i| {
                let p = 100.0 + f64::from(i);
                candle(p, p + 1.0, p - 1.0, p)
            })
            .collect();
        assert_eq!(renko_atr(&data, 14), Vec::new());
    }

    #[test]
    fn renko_atr_produces_aligned_bricks() {
        let mut data = Vec::new();
        let mut price = 100.0;
        for _ in 0..40 {
            data.push(candle(price, price + 0.5, price - 0.5, price));
            price += 0.3;
        }
        for _ in 0..20 {
            data.push(candle(price, price + 0.5, price - 0.5, price));
            price -= 0.8;
        }
        let bricks = renko_atr(&data, 14);
        assert_ne!(bricks.len(), 0);
        for brick in &bricks {
            let body = (brick.close - brick.open).abs();
            assert!(body > 0.0);
            assert!(brick.high >= brick.open.max(brick.close));
            assert!(brick.low <= brick.open.min(brick.close));
        }
    }

    #[test]
    fn renko_atr_fixed_box_size() {
        let mut data = Vec::new();
        let mut price = 50_000.0;
        for _ in 0..60 {
            data.push(candle(price, price + 200.0, price - 50.0, price + 100.0));
            price += 500.0;
        }
        let bricks = renko_atr(&data, 14);
        assert!(bricks.len() > 1);
        let size0 = (bricks[0].close - bricks[0].open).abs();
        for b in &bricks {
            let size = (b.close - b.open).abs();
            assert!(
                (size - size0).abs() < 1e-9,
                "ATR Renko box size must stay fixed: {size} vs {size0}"
            );
        }
    }

    #[test]
    fn renko_reversal_not_same_price_band() {
        // Fixed synthetic path: build enough bars for ATR(14), then force a clean up then reverse.
        let mut data = Vec::new();
        let mut price = 100.0;
        for _ in 0..20 {
            data.push(candle(price, price + 1.0, price - 0.5, price + 0.5));
            price += 1.0;
        }
        // Strong drop to force reversal after ups.
        for _ in 0..15 {
            data.push(candle(price, price + 0.2, price - 3.0, price - 2.5));
            price -= 2.5;
        }
        let bricks = renko_atr(&data, 14);
        assert!(bricks.len() >= 2);
        for window in bricks.windows(2) {
            let a = &window[0];
            let b = &window[1];
            if a.up == b.up {
                continue;
            }
            let a_lo = a.open.min(a.close);
            let a_hi = a.open.max(a.close);
            let b_lo = b.open.min(b.close);
            let b_hi = b.open.max(b.close);
            let same_band = (a_lo - b_lo).abs() < 1e-9 && (a_hi - b_hi).abs() < 1e-9;
            assert!(
                !same_band,
                "opposite bricks must not share the same price band: {a:?} then {b:?}"
            );
            // Diagonal share: top of lower brick == bottom of higher brick.
            let share = (a_hi - b_lo).abs() < 1e-9 || (b_hi - a_lo).abs() < 1e-9;
            assert!(
                share,
                "reversal bricks must share one edge diagonally: {a:?} then {b:?}"
            );
        }
    }

    #[test]
    fn renko_multi_brick_wicks_not_exaggerated() {
        let mut data = Vec::new();
        let mut price = 100.0;
        for _ in 0..20 {
            data.push(candle(price, price + 0.5, price - 0.5, price));
            price += 0.2;
        }
        // One candle that spans many brick sizes upward.
        data.push(candle(price, price + 20.0, price - 0.1, price + 19.0));
        let bricks = renko_atr(&data, 14);
        assert!(bricks.len() > 3);
        let size = (bricks[0].close - bricks[0].open).abs();
        for b in &bricks {
            if !b.up {
                continue;
            }
            let body_hi = b.open.max(b.close);
            let wick_len = b.high - body_hi;
            assert!(
                wick_len <= size + 1e-9,
                "up wick longer than one box is exaggerated: wick={wick_len} size={size} brick={b:?}"
            );
        }
    }
}
