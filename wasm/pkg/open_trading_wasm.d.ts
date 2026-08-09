/* tslint:disable */
/* eslint-disable */

/**
 * Result of Cipher B: `WaveTrend` WT1, WT2, and divergence markers (index + kind: 0=bullish, 1=bearish).
 */
export class CipherBResult {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    readonly div_indices: Uint32Array;
    readonly div_kinds: Uint8Array;
    readonly wt1: Float64Array;
    readonly wt2: Float64Array;
}

/**
 * Result of NVI/PVI: nvi and pvi series.
 */
export class NviPviResult {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    readonly nvi: Float64Array;
    readonly pvi: Float64Array;
}

/**
 * `OpenTrading` WASM module.
 */
export class OpenTradingWasm {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Hello function for debugging and contact info.
     */
    hello(): string;
    constructor();
}

/**
 * Result of Stochastic RSI: %K and %D series (0–100). None values as NaN.
 */
export class StochRsiResult {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    readonly d: Float64Array;
    readonly k: Float64Array;
}

/**
 * Result of ADX: adx, plusDi, minusDi (invalid bars as NaN).
 */
export class WasmAdx {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    readonly adx: Float64Array;
    readonly minus_di: Float64Array;
    readonly plus_di: Float64Array;
}

/**
 * Result of Bollinger Bands: upper, middle, lower (invalid bars as NaN).
 */
export class WasmBollinger {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    readonly lower: Float64Array;
    readonly middle: Float64Array;
    readonly upper: Float64Array;
}

/**
 * WASM-compatible Heikin Ashi candle.
 */
export class WasmHeikinAshi {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    readonly close: number;
    readonly high: number;
    readonly low: number;
    readonly open: number;
}

/**
 * WASM-compatible MACD point.
 */
export class WasmMacd {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    readonly histogram: number;
    readonly macd: number;
    readonly signal: number;
}

/**
 * WASM-compatible OHLCV data.
 */
export class WasmOhlcv {
    free(): void;
    [Symbol.dispose](): void;
    constructor(open: number, high: number, low: number, close: number, volume: number);
}

/**
 * WASM-compatible Renko brick.
 */
export class WasmRenkoBrick {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    readonly close: number;
    readonly high: number;
    readonly low: number;
    readonly open: number;
    readonly source_index: number;
    readonly up: boolean;
}

/**
 * Calculate Accumulation/Distribution.
 */
export function calculate_accumulation_distribution(ohlcv: WasmOhlcv[]): Float64Array;

/**
 * Calculate ADX with +DI and -DI. Invalid bars as NaN (+DI/-DI before period-1, ADX before 2*period-2).
 */
export function calculate_adx(high: Float64Array, low: Float64Array, close: Float64Array, period: number): WasmAdx;

/**
 * Calculate ATR. Invalid bars (first period-1) as NaN.
 */
export function calculate_atr(high: Float64Array, low: Float64Array, close: Float64Array, period: number): Float64Array;

/**
 * Calculate Bollinger Bands. Invalid bars (before period) have NaN.
 */
export function calculate_bollinger(closes: Float64Array, period: number, mult: number): WasmBollinger;

/**
 * Breakout indicator: 1.0 (up break), -1.0 (down break), 0.0 (none), NaN for bars before period.
 * `smooth_bars`: 1 = raw signal; >= 2 = moving average over last `smooth_bars` bars for a smoother line.
 */
export function calculate_breakout(high: Float64Array, low: Float64Array, close: Float64Array, period: number, smooth_bars: number): Float64Array;

/**
 * VMC Cipher B style: `WaveTrend` oscillator + pivot-based divergence detection.
 */
export function calculate_cipher_b(ohlcv: WasmOhlcv[]): CipherBResult;

/**
 * Calculate Chaikin Money Flow. NaN for bars before period.
 */
export function calculate_cmf(ohlcv: WasmOhlcv[], period: number): Float64Array;

/**
 * Calculate Ease of Movement. NaN for bars before period.
 */
export function calculate_eom(ohlcv: WasmOhlcv[], period: number): Float64Array;

/**
 * Calculate Heikin Ashi candles from OHLCV data.
 */
export function calculate_heikin_ashi(ohlcv: WasmOhlcv[]): WasmHeikinAshi[];

/**
 * Calculate MACD from close prices.
 */
export function calculate_macd(closes: Float64Array, fast: number, slow: number, signal: number): WasmMacd[];

/**
 * Calculate MFI from OHLCV data.
 * Returns `Vec<f64>` where `None` values are represented as NaN.
 */
export function calculate_mfi(ohlcv: WasmOhlcv[], period: number): Float64Array;

/**
 * Calculate Negative Volume Index and Positive Volume Index.
 */
export function calculate_nvi_pvi(ohlcv: WasmOhlcv[]): NviPviResult;

/**
 * Calculate On-Balance Volume.
 */
export function calculate_obv(ohlcv: WasmOhlcv[]): Float64Array;

/**
 * Calculate performance periods (1D, 1W, 1M, 3M, 6M, 1Y) from daily closes.
 * Returns an array of length 6 in this fixed order, with NaN for missing periods.
 */
export function calculate_performance_periods(closes: Float64Array): Float64Array;

/**
 * Calculate ATR-based Renko bricks from OHLCV data (ATR Renko).
 */
export function calculate_renko_atr(ohlcv: WasmOhlcv[], atr_period: number): WasmRenkoBrick[];

/**
 * Calculate Renko bricks with a fixed box size.
 */
export function calculate_renko_box(ohlcv: WasmOhlcv[], brick_size: number, start_index: number): WasmRenkoBrick[];

/**
 * Calculate RSI from close prices.
 * Returns `Vec<f64>` where `None` values are represented as NaN.
 */
export function calculate_rsi(closes: Float64Array, period: number): Float64Array;

/**
 * Calculate Stochastic RSI from close prices.
 * Default-style params: `rsi_period`=14, `stoch_period`=14, `smooth_k`=3, `smooth_d`=3.
 */
export function calculate_stoch_rsi(closes: Float64Array, rsi_period: number, stoch_period: number, smooth_k: number, smooth_d: number): StochRsiResult;

/**
 * Calculate Volume Price Trend.
 */
export function calculate_vpt(ohlcv: WasmOhlcv[]): Float64Array;

/**
 * Calculate VWAP. `times_utc_sec`: bar timestamps in seconds (UTC); used to reset session by day. If empty or length mismatch, single session.
 */
export function calculate_vwap(ohlcv: WasmOhlcv[], times_utc_sec: Float64Array): Float64Array;

/**
 * Compute change and `change_pct` from `last_price` and reference price (fixed = UTC midnight).
 * Returns [change, `change_pct`]. If reference is 0 or non-finite, returns [0.0, 0.0].
 */
export function compute_24h_change(last_price: number, price_at_utc_midnight: number): Float64Array;

/**
 * Detect reversal pattern on one bar. `pattern_flags`: bit0 engulfing, bit1 hammer, bit2 doji.
 * Returns 0 none, 1 bull engulf, 2 bear engulf, 3 hammer, 4 shooting star, 5 doji.
 */
export function detect_reversal_bar(open: Float64Array, high: Float64Array, low: Float64Array, close: Float64Array, volume: Float64Array, index: number, pattern_flags: number): number;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_cipherbresult_free: (a: number, b: number) => void;
    readonly __wbg_nvipviresult_free: (a: number, b: number) => void;
    readonly __wbg_opentradingwasm_free: (a: number, b: number) => void;
    readonly __wbg_stochrsiresult_free: (a: number, b: number) => void;
    readonly __wbg_wasmadx_free: (a: number, b: number) => void;
    readonly __wbg_wasmbollinger_free: (a: number, b: number) => void;
    readonly __wbg_wasmheikinashi_free: (a: number, b: number) => void;
    readonly __wbg_wasmmacd_free: (a: number, b: number) => void;
    readonly __wbg_wasmohlcv_free: (a: number, b: number) => void;
    readonly __wbg_wasmrenkobrick_free: (a: number, b: number) => void;
    readonly calculate_accumulation_distribution: (a: number, b: number) => [number, number];
    readonly calculate_adx: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly calculate_atr: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly calculate_bollinger: (a: number, b: number, c: number, d: number) => number;
    readonly calculate_breakout: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number];
    readonly calculate_cipher_b: (a: number, b: number) => number;
    readonly calculate_cmf: (a: number, b: number, c: number) => [number, number];
    readonly calculate_eom: (a: number, b: number, c: number) => [number, number];
    readonly calculate_heikin_ashi: (a: number, b: number) => [number, number];
    readonly calculate_macd: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly calculate_mfi: (a: number, b: number, c: number) => [number, number];
    readonly calculate_nvi_pvi: (a: number, b: number) => number;
    readonly calculate_obv: (a: number, b: number) => [number, number];
    readonly calculate_performance_periods: (a: number, b: number) => [number, number];
    readonly calculate_renko_atr: (a: number, b: number, c: number) => [number, number];
    readonly calculate_renko_box: (a: number, b: number, c: number, d: number) => [number, number];
    readonly calculate_rsi: (a: number, b: number, c: number) => [number, number];
    readonly calculate_stoch_rsi: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly calculate_vpt: (a: number, b: number) => [number, number];
    readonly calculate_vwap: (a: number, b: number, c: number, d: number) => [number, number];
    readonly cipherbresult_div_indices: (a: number) => [number, number];
    readonly cipherbresult_div_kinds: (a: number) => [number, number];
    readonly cipherbresult_wt1: (a: number) => [number, number];
    readonly cipherbresult_wt2: (a: number) => [number, number];
    readonly compute_24h_change: (a: number, b: number) => [number, number];
    readonly detect_reversal_bar: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => number;
    readonly nvipviresult_nvi: (a: number) => [number, number];
    readonly nvipviresult_pvi: (a: number) => [number, number];
    readonly opentradingwasm_hello: (a: number) => [number, number];
    readonly opentradingwasm_new: () => number;
    readonly stochrsiresult_d: (a: number) => [number, number];
    readonly stochrsiresult_k: (a: number) => [number, number];
    readonly wasmadx_adx: (a: number) => [number, number];
    readonly wasmadx_minus_di: (a: number) => [number, number];
    readonly wasmadx_plus_di: (a: number) => [number, number];
    readonly wasmbollinger_lower: (a: number) => [number, number];
    readonly wasmbollinger_middle: (a: number) => [number, number];
    readonly wasmbollinger_upper: (a: number) => [number, number];
    readonly wasmheikinashi_close: (a: number) => number;
    readonly wasmheikinashi_high: (a: number) => number;
    readonly wasmheikinashi_low: (a: number) => number;
    readonly wasmheikinashi_open: (a: number) => number;
    readonly wasmohlcv_new: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly wasmrenkobrick_source_index: (a: number) => number;
    readonly wasmrenkobrick_up: (a: number) => number;
    readonly wasmmacd_histogram: (a: number) => number;
    readonly wasmmacd_macd: (a: number) => number;
    readonly wasmmacd_signal: (a: number) => number;
    readonly wasmrenkobrick_close: (a: number) => number;
    readonly wasmrenkobrick_high: (a: number) => number;
    readonly wasmrenkobrick_low: (a: number) => number;
    readonly wasmrenkobrick_open: (a: number) => number;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __externref_table_alloc: () => number;
    readonly __externref_drop_slice: (a: number, b: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
