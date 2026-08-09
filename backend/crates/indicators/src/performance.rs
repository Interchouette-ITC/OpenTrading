// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Performance calculations for fixed periods (1D, 1W, 1M, 3M, 6M, 1Y) on daily candles.

/// Percent-change results for standard periods.
#[derive(Debug, Clone, Copy, Default)]
pub struct PerformancePeriods {
    pub one_d: Option<f64>,
    pub one_w: Option<f64>,
    pub one_m: Option<f64>,
    pub three_m: Option<f64>,
    pub six_m: Option<f64>,
    pub one_y: Option<f64>,
}

/// Computes close-to-close percent changes for the standard periods.
///
/// `closes` are daily closes ordered oldest → newest.
#[must_use]
pub fn compute_period_returns(closes: &[f64]) -> PerformancePeriods {
    const MIN_1D: usize = 2;
    const MIN_1W: usize = 8;
    const MIN_1M: usize = 31;
    const MIN_3M: usize = 92;
    const MIN_6M: usize = 183;
    const DAYS_PER_YEAR: usize = 366;

    let n = closes.len();
    if n < MIN_1D {
        return PerformancePeriods::default();
    }
    let last_close = closes[n.saturating_sub(1)];

    let mut out = PerformancePeriods::default();

    // 1D: last two daily closes.
    if n >= MIN_1D {
        let start = closes[n - MIN_1D];
        out.one_d = percent_change(start, last_close);
    }

    // 1W.
    if n >= MIN_1W {
        let start = closes[n - MIN_1W];
        out.one_w = percent_change(start, last_close);
    }

    // 1M.
    if n >= MIN_1M {
        let start = closes[n - MIN_1M];
        out.one_m = percent_change(start, last_close);
    }

    // 3M.
    if n >= MIN_3M {
        let start = closes[n - MIN_3M];
        out.three_m = percent_change(start, last_close);
    }

    // 6M.
    if n >= MIN_6M {
        let start = closes[n - MIN_6M];
        out.six_m = percent_change(start, last_close);
    }

    // 1Y: only when a full year is available.
    if n >= DAYS_PER_YEAR {
        let start = closes[n - DAYS_PER_YEAR];
        out.one_y = percent_change(start, last_close);
    }

    out
}

fn percent_change(start: f64, end: f64) -> Option<f64> {
    if !start.is_finite() || start == 0.0 || !end.is_finite() {
        return None;
    }
    Some(((end - start) / start) * 100.0)
}
