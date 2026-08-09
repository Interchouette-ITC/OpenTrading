// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! WASM bindings for open-trading indicators.
//! Uses shared indicators crate from backend.

// wasm_bindgen ABI requires Vec for array parameters; slice refs are not supported in exported functions.
#![allow(clippy::needless_pass_by_value)]
// wasm_bindgen does not support const fn.
#![allow(clippy::missing_const_for_fn)]

mod utils;

use open_trading_indicators::{
    accumulation_distribution, adx, atr, bollinger, breakout, chaikin_money_flow, cipher_b,
    compute_period_returns, detect_reversal_at, ease_of_movement, heikin_ashi, macd, mfi, nvi_pvi,
    obv, renko_atr, renko_box, reversal_kind_code, rsi, stoch_rsi, volume_price_trend, vwap,
    HeikinAshiCandle, MacdPoint, Ohlcv, PerformancePeriods, RenkoBrick, ReversalPatternFlags,
};
use utils::js_log::{atob, log};
use wasm_bindgen::prelude::*;

/// `OpenTrading` WASM module.
#[wasm_bindgen]
pub struct OpenTradingWasm {}

#[wasm_bindgen]
impl OpenTradingWasm {
    #[wasm_bindgen(constructor)]
    #[must_use]
    pub fn new() -> Self {
        Self {}
    }

    /// Hello function for debugging and contact info.
    pub fn hello(&mut self) -> String {
        let greetings = "Hello Web Assembly! My Name is Greg, I am glad you are looking under the hood, found any bug ? having an error log ? please kindly contact me at ".to_string();
        log(greetings.clone());
        log(atob("Z3JlZ29yeUBpbnRlcmNob3VldHRlLm5ldA==".to_string())
            .as_string()
            .unwrap_or_default());
        greetings
    }
}

impl Default for OpenTradingWasm {
    fn default() -> Self {
        Self::new()
    }
}

/// Compute change and `change_pct` from `last_price` and reference price (fixed = UTC midnight).
/// Returns [change, `change_pct`]. If reference is 0 or non-finite, returns [0.0, 0.0].
#[wasm_bindgen]
#[must_use]
pub fn compute_24h_change(last_price: f64, price_at_utc_midnight: f64) -> Vec<f64> {
    if price_at_utc_midnight == 0.0 || !price_at_utc_midnight.is_finite() {
        return vec![0.0, 0.0];
    }
    let change = last_price - price_at_utc_midnight;
    let change_pct = (change / price_at_utc_midnight) * 100.0;
    vec![change, change_pct]
}

/// WASM-compatible OHLCV data.
#[wasm_bindgen]
pub struct WasmOhlcv {
    open: f64,
    high: f64,
    low: f64,
    close: f64,
    volume: f64,
}

#[wasm_bindgen]
impl WasmOhlcv {
    #[wasm_bindgen(constructor)]
    #[must_use]
    pub fn new(open: f64, high: f64, low: f64, close: f64, volume: f64) -> Self {
        Self {
            open,
            high,
            low,
            close,
            volume,
        }
    }
}

impl From<WasmOhlcv> for Ohlcv {
    fn from(w: WasmOhlcv) -> Self {
        Self::new(w.open, w.high, w.low, w.close, w.volume)
    }
}

/// WASM-compatible Heikin Ashi candle.
#[wasm_bindgen]
pub struct WasmHeikinAshi {
    open: f64,
    high: f64,
    low: f64,
    close: f64,
}

#[wasm_bindgen]
impl WasmHeikinAshi {
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn open(&self) -> f64 {
        self.open
    }
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn high(&self) -> f64 {
        self.high
    }
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn low(&self) -> f64 {
        self.low
    }
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn close(&self) -> f64 {
        self.close
    }
}

impl From<HeikinAshiCandle> for WasmHeikinAshi {
    fn from(h: HeikinAshiCandle) -> Self {
        Self {
            open: h.open,
            high: h.high,
            low: h.low,
            close: h.close,
        }
    }
}

/// WASM-compatible MACD point.
#[wasm_bindgen]
pub struct WasmMacd {
    macd: f64,
    signal: f64,
    histogram: f64,
}

#[wasm_bindgen]
impl WasmMacd {
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn macd(&self) -> f64 {
        self.macd
    }
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn signal(&self) -> f64 {
        self.signal
    }
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn histogram(&self) -> f64 {
        self.histogram
    }
}

impl From<MacdPoint> for WasmMacd {
    fn from(m: MacdPoint) -> Self {
        Self {
            macd: m.macd,
            signal: m.signal,
            histogram: m.histogram,
        }
    }
}

/// Calculate Heikin Ashi candles from OHLCV data.
#[wasm_bindgen]
#[must_use]
pub fn calculate_heikin_ashi(ohlcv: Vec<WasmOhlcv>) -> Vec<WasmHeikinAshi> {
    let ohlcv_rust: Vec<Ohlcv> = ohlcv.into_iter().map(Into::into).collect();
    heikin_ashi(&ohlcv_rust)
        .into_iter()
        .map(Into::into)
        .collect()
}

/// WASM-compatible Renko brick.
#[wasm_bindgen]
pub struct WasmRenkoBrick {
    open: f64,
    high: f64,
    low: f64,
    close: f64,
    source_index: u32,
    up: bool,
}

#[wasm_bindgen]
impl WasmRenkoBrick {
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn open(&self) -> f64 {
        self.open
    }
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn high(&self) -> f64 {
        self.high
    }
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn low(&self) -> f64 {
        self.low
    }
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn close(&self) -> f64 {
        self.close
    }
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn source_index(&self) -> u32 {
        self.source_index
    }
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn up(&self) -> bool {
        self.up
    }
}

impl From<RenkoBrick> for WasmRenkoBrick {
    fn from(b: RenkoBrick) -> Self {
        Self {
            open: b.open,
            high: b.high,
            low: b.low,
            close: b.close,
            source_index: u32::try_from(b.source_index).unwrap_or(0),
            up: b.up,
        }
    }
}

/// Calculate ATR-based Renko bricks from OHLCV data (ATR Renko).
#[wasm_bindgen]
#[must_use]
pub fn calculate_renko_atr(ohlcv: Vec<WasmOhlcv>, atr_period: usize) -> Vec<WasmRenkoBrick> {
    let ohlcv_rust: Vec<Ohlcv> = ohlcv.into_iter().map(Into::into).collect();
    renko_atr(&ohlcv_rust, atr_period)
        .into_iter()
        .map(Into::into)
        .collect()
}

/// Calculate Renko bricks with a fixed box size.
#[wasm_bindgen]
#[must_use]
pub fn calculate_renko_box(
    ohlcv: Vec<WasmOhlcv>,
    brick_size: f64,
    start_index: usize,
) -> Vec<WasmRenkoBrick> {
    let ohlcv_rust: Vec<Ohlcv> = ohlcv.into_iter().map(Into::into).collect();
    renko_box(&ohlcv_rust, brick_size, start_index)
        .into_iter()
        .map(Into::into)
        .collect()
}

/// Calculate MACD from close prices.
#[wasm_bindgen]
#[must_use]
pub fn calculate_macd(closes: Vec<f64>, fast: usize, slow: usize, signal: usize) -> Vec<WasmMacd> {
    macd(&closes, fast, slow, signal)
        .into_iter()
        .map(Into::into)
        .collect()
}

/// Calculate RSI from close prices.
/// Returns `Vec<f64>` where `None` values are represented as NaN.
#[wasm_bindgen]
#[must_use]
pub fn calculate_rsi(closes: Vec<f64>, period: usize) -> Vec<f64> {
    rsi(&closes, period)
        .into_iter()
        .map(|o| o.unwrap_or(f64::NAN))
        .collect()
}

/// Calculate MFI from OHLCV data.
/// Returns `Vec<f64>` where `None` values are represented as NaN.
#[wasm_bindgen]
#[must_use]
pub fn calculate_mfi(ohlcv: Vec<WasmOhlcv>, period: usize) -> Vec<f64> {
    let ohlcv_rust: Vec<Ohlcv> = ohlcv.into_iter().map(Into::into).collect();
    mfi(&ohlcv_rust, period)
        .into_iter()
        .map(|o| o.unwrap_or(f64::NAN))
        .collect()
}

/// Calculate Chaikin Money Flow. NaN for bars before period.
#[wasm_bindgen]
#[must_use]
pub fn calculate_cmf(ohlcv: Vec<WasmOhlcv>, period: usize) -> Vec<f64> {
    let ohlcv_rust: Vec<Ohlcv> = ohlcv.into_iter().map(Into::into).collect();
    chaikin_money_flow(&ohlcv_rust, period)
        .into_iter()
        .map(|o| o.unwrap_or(f64::NAN))
        .collect()
}

/// Calculate On-Balance Volume.
#[wasm_bindgen]
#[must_use]
pub fn calculate_obv(ohlcv: Vec<WasmOhlcv>) -> Vec<f64> {
    let ohlcv_rust: Vec<Ohlcv> = ohlcv.into_iter().map(Into::into).collect();
    obv(&ohlcv_rust)
}

/// Calculate VWAP. `times_utc_sec`: bar timestamps in seconds (UTC); used to reset session by day. If empty or length mismatch, single session.
#[wasm_bindgen]
#[must_use]
pub fn calculate_vwap(ohlcv: Vec<WasmOhlcv>, times_utc_sec: Vec<f64>) -> Vec<f64> {
    let ohlcv_rust: Vec<Ohlcv> = ohlcv.into_iter().map(Into::into).collect();
    #[allow(clippy::cast_possible_truncation)]
    let times: Vec<i64> = times_utc_sec.into_iter().map(|t| t as i64).collect();
    vwap(&ohlcv_rust, &times)
}

/// Calculate Accumulation/Distribution.
#[wasm_bindgen]
#[must_use]
pub fn calculate_accumulation_distribution(ohlcv: Vec<WasmOhlcv>) -> Vec<f64> {
    let ohlcv_rust: Vec<Ohlcv> = ohlcv.into_iter().map(Into::into).collect();
    accumulation_distribution(&ohlcv_rust)
}

/// Calculate Ease of Movement. NaN for bars before period.
#[wasm_bindgen]
#[must_use]
pub fn calculate_eom(ohlcv: Vec<WasmOhlcv>, period: usize) -> Vec<f64> {
    let ohlcv_rust: Vec<Ohlcv> = ohlcv.into_iter().map(Into::into).collect();
    ease_of_movement(&ohlcv_rust, period)
        .into_iter()
        .map(|o| o.unwrap_or(f64::NAN))
        .collect()
}

/// Calculate Volume Price Trend.
#[wasm_bindgen]
#[must_use]
pub fn calculate_vpt(ohlcv: Vec<WasmOhlcv>) -> Vec<f64> {
    let ohlcv_rust: Vec<Ohlcv> = ohlcv.into_iter().map(Into::into).collect();
    volume_price_trend(&ohlcv_rust)
}

/// Result of NVI/PVI: nvi and pvi series.
#[wasm_bindgen]
pub struct NviPviResult {
    nvi: Vec<f64>,
    pvi: Vec<f64>,
}

#[wasm_bindgen]
impl NviPviResult {
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn nvi(&self) -> Vec<f64> {
        self.nvi.clone()
    }
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn pvi(&self) -> Vec<f64> {
        self.pvi.clone()
    }
}

/// Calculate Negative Volume Index and Positive Volume Index.
#[wasm_bindgen]
#[must_use]
pub fn calculate_nvi_pvi(ohlcv: Vec<WasmOhlcv>) -> NviPviResult {
    let ohlcv_rust: Vec<Ohlcv> = ohlcv.into_iter().map(Into::into).collect();
    let (nvi, pvi) = nvi_pvi(&ohlcv_rust);
    NviPviResult { nvi, pvi }
}

/// Result of Stochastic RSI: %K and %D series (0–100). None values as NaN.
#[wasm_bindgen]
pub struct StochRsiResult {
    k: Vec<f64>,
    d: Vec<f64>,
}

#[wasm_bindgen]
impl StochRsiResult {
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn k(&self) -> Vec<f64> {
        self.k.clone()
    }
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn d(&self) -> Vec<f64> {
        self.d.clone()
    }
}

/// Calculate Stochastic RSI from close prices.
/// Default-style params: `rsi_period`=14, `stoch_period`=14, `smooth_k`=3, `smooth_d`=3.
#[wasm_bindgen]
#[must_use]
pub fn calculate_stoch_rsi(
    closes: Vec<f64>,
    rsi_period: usize,
    stoch_period: usize,
    smooth_k: usize,
    smooth_d: usize,
) -> StochRsiResult {
    let (k, d) = stoch_rsi(&closes, rsi_period, stoch_period, smooth_k, smooth_d);
    StochRsiResult {
        k: k.into_iter().map(|o| o.unwrap_or(f64::NAN)).collect(),
        d: d.into_iter().map(|o| o.unwrap_or(f64::NAN)).collect(),
    }
}

/// Result of Cipher B: `WaveTrend` WT1, WT2, and divergence markers (index + kind: 0=bullish, 1=bearish).
#[wasm_bindgen]
pub struct CipherBResult {
    wt1: Vec<f64>,
    wt2: Vec<f64>,
    div_indices: Vec<u32>,
    div_kinds: Vec<u8>,
}

#[wasm_bindgen]
impl CipherBResult {
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn wt1(&self) -> Vec<f64> {
        self.wt1.clone()
    }
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn wt2(&self) -> Vec<f64> {
        self.wt2.clone()
    }
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn div_indices(&self) -> Vec<u32> {
        self.div_indices.clone()
    }
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn div_kinds(&self) -> Vec<u8> {
        self.div_kinds.clone()
    }
}

/// VMC Cipher B style: `WaveTrend` oscillator + pivot-based divergence detection.
#[wasm_bindgen]
#[must_use]
pub fn calculate_cipher_b(ohlcv: Vec<WasmOhlcv>) -> CipherBResult {
    let ohlcv_rust: Vec<Ohlcv> = ohlcv.into_iter().map(Into::into).collect();
    let result = cipher_b(&ohlcv_rust);
    CipherBResult {
        wt1: result
            .wt1
            .into_iter()
            .map(|o| o.unwrap_or(f64::NAN))
            .collect(),
        wt2: result
            .wt2
            .into_iter()
            .map(|o| o.unwrap_or(f64::NAN))
            .collect(),
        div_indices: result
            .div_indices
            .into_iter()
            .map(|i| u32::try_from(i).unwrap_or(0))
            .collect(),
        div_kinds: result.div_kinds.into_iter().map(|k| k as u8).collect(),
    }
}

/// Result of Bollinger Bands: upper, middle, lower (invalid bars as NaN).
#[wasm_bindgen]
pub struct WasmBollinger {
    upper: Vec<f64>,
    middle: Vec<f64>,
    lower: Vec<f64>,
}

#[wasm_bindgen]
impl WasmBollinger {
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn upper(&self) -> Vec<f64> {
        self.upper.clone()
    }
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn middle(&self) -> Vec<f64> {
        self.middle.clone()
    }
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn lower(&self) -> Vec<f64> {
        self.lower.clone()
    }
}

/// Calculate Bollinger Bands. Invalid bars (before period) have NaN.
#[wasm_bindgen]
#[must_use]
pub fn calculate_bollinger(closes: Vec<f64>, period: usize, mult: f64) -> WasmBollinger {
    let result = bollinger(&closes, period, mult);
    let nan = f64::NAN;
    let upper: Vec<f64> = result
        .iter()
        .map(|p| {
            if p.upper == 0.0 && p.middle == 0.0 && p.lower == 0.0 {
                nan
            } else {
                p.upper
            }
        })
        .collect();
    let middle: Vec<f64> = result
        .iter()
        .map(|p| {
            if p.upper == 0.0 && p.middle == 0.0 && p.lower == 0.0 {
                nan
            } else {
                p.middle
            }
        })
        .collect();
    let lower: Vec<f64> = result
        .iter()
        .map(|p| {
            if p.upper == 0.0 && p.middle == 0.0 && p.lower == 0.0 {
                nan
            } else {
                p.lower
            }
        })
        .collect();
    WasmBollinger {
        upper,
        middle,
        lower,
    }
}

/// Calculate ATR. Invalid bars (first period-1) as NaN.
#[wasm_bindgen]
#[must_use]
pub fn calculate_atr(high: Vec<f64>, low: Vec<f64>, close: Vec<f64>, period: usize) -> Vec<f64> {
    let result = atr(&high, &low, &close, period);
    let skip = period.saturating_sub(1);
    (0..skip)
        .map(|_| f64::NAN)
        .chain(result.into_iter().skip(skip))
        .collect()
}

/// Result of ADX: adx, plusDi, minusDi (invalid bars as NaN).
#[wasm_bindgen]
pub struct WasmAdx {
    adx: Vec<f64>,
    plus_di: Vec<f64>,
    minus_di: Vec<f64>,
}

#[wasm_bindgen]
impl WasmAdx {
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn adx(&self) -> Vec<f64> {
        self.adx.clone()
    }
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn plus_di(&self) -> Vec<f64> {
        self.plus_di.clone()
    }
    #[wasm_bindgen(getter)]
    #[must_use]
    pub fn minus_di(&self) -> Vec<f64> {
        self.minus_di.clone()
    }
}

/// Calculate ADX with +DI and -DI. Invalid bars as NaN (+DI/-DI before period-1, ADX before 2*period-2).
#[wasm_bindgen]
#[must_use]
pub fn calculate_adx(high: Vec<f64>, low: Vec<f64>, close: Vec<f64>, period: usize) -> WasmAdx {
    let result = adx(&high, &low, &close, period);
    let nan = f64::NAN;
    let di_start = period.saturating_sub(1);
    let adx_start = 2 * period.saturating_sub(1);
    let adx_vec: Vec<f64> = result
        .iter()
        .enumerate()
        .map(|(i, p)| if i < adx_start { nan } else { p.adx })
        .collect();
    let plus_di: Vec<f64> = result
        .iter()
        .enumerate()
        .map(|(i, p)| if i < di_start { nan } else { p.plus_di })
        .collect();
    let minus_di: Vec<f64> = result
        .iter()
        .enumerate()
        .map(|(i, p)| if i < di_start { nan } else { p.minus_di })
        .collect();
    WasmAdx {
        adx: adx_vec,
        plus_di,
        minus_di,
    }
}

/// Breakout indicator: 1.0 (up break), -1.0 (down break), 0.0 (none), NaN for bars before period.
/// `smooth_bars`: 1 = raw signal; >= 2 = moving average over last `smooth_bars` bars for a smoother line.
#[wasm_bindgen]
#[must_use]
pub fn calculate_breakout(
    high: Vec<f64>,
    low: Vec<f64>,
    close: Vec<f64>,
    period: usize,
    smooth_bars: usize,
) -> Vec<f64> {
    breakout(&high, &low, &close, period, smooth_bars)
}

/// Detect reversal pattern on one bar. `pattern_flags`: bit0 engulfing, bit1 hammer, bit2 doji.
/// Returns 0 none, 1 bull engulf, 2 bear engulf, 3 hammer, 4 shooting star, 5 doji.
#[wasm_bindgen]
#[must_use]
pub fn detect_reversal_bar(
    open: Vec<f64>,
    high: Vec<f64>,
    low: Vec<f64>,
    close: Vec<f64>,
    volume: Vec<f64>,
    index: usize,
    pattern_flags: u8,
) -> u8 {
    let len = open.len();
    if high.len() != len || low.len() != len || close.len() != len {
        return 0;
    }
    let candles: Vec<Ohlcv> = (0..len)
        .map(|i| {
            Ohlcv::new(
                open[i],
                high[i],
                low[i],
                close[i],
                volume.get(i).copied().unwrap_or(0.0),
            )
        })
        .collect();
    detect_reversal_at(
        &candles,
        index,
        ReversalPatternFlags {
            engulfing: pattern_flags & 1 != 0,
            hammer: pattern_flags & 2 != 0,
            doji: pattern_flags & 4 != 0,
        },
    )
    .map_or(0, reversal_kind_code)
}

/// Calculate performance periods (1D, 1W, 1M, 3M, 6M, 1Y) from daily closes.
/// Returns an array of length 6 in this fixed order, with NaN for missing periods.
#[wasm_bindgen]
#[must_use]
pub fn calculate_performance_periods(closes: Vec<f64>) -> Vec<f64> {
    let periods: PerformancePeriods = compute_period_returns(&closes);
    [
        periods.one_d,
        periods.one_w,
        periods.one_m,
        periods.three_m,
        periods.six_m,
        periods.one_y,
    ]
    .into_iter()
    .map(|o| o.unwrap_or(f64::NAN))
    .collect()
}
