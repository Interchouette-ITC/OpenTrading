// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! RSI (Relative Strength Index). Default period 14.

/// RSI for one bar.
#[must_use]
pub fn rsi(closes: &[f64], period: usize) -> Vec<Option<f64>> {
    if period == 0 || closes.len() <= period {
        return closes.iter().map(|_| None).collect();
    }
    let mut out = vec![None; closes.len()];
    for i in period..closes.len() {
        let window = &closes[i.saturating_sub(period)..=i];
        let gains: f64 = window
            .windows(2)
            .filter_map(|w| {
                let d = w[1] - w[0];
                if d > 0.0 { Some(d) } else { None }
            })
            .sum();
        let losses: f64 = window
            .windows(2)
            .filter_map(|w| {
                let d = w[0] - w[1];
                if d > 0.0 { Some(d) } else { None }
            })
            .sum();
        let period_f = f64::from(period.try_into().unwrap_or(u32::MAX));
        let avg_gain = gains / period_f;
        let avg_loss = losses / period_f;
        out[i] = if avg_loss == 0.0 {
            Some(100.0)
        } else {
            let rs = avg_gain / avg_loss;
            Some(100.0 - (100.0 / (1.0 + rs)))
        };
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rsi_short_input() {
        let out = rsi(&[1.0, 2.0], 14);
        assert_eq!(out.len(), 2);
        assert!(out.iter().all(Option::is_none));
    }

    #[test]
    fn rsi_enough_input() {
        let closes: Vec<f64> = (0..20)
            .map(|i| 100.0 + f64::from(i.try_into().unwrap_or(u32::MAX)))
            .collect();
        let out = rsi(&closes, 14);
        assert_eq!(out.len(), 20);
        assert!(out[14].is_some());
    }
}
