/* @ts-self-types="./open_trading_wasm.d.ts" */

/**
 * Result of Cipher B: `WaveTrend` WT1, WT2, and divergence markers (index + kind: 0=bullish, 1=bearish).
 */
export class CipherBResult {
    static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(CipherBResult.prototype);
        obj.__wbg_ptr = ptr;
        CipherBResultFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        CipherBResultFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_cipherbresult_free(ptr, 0);
    }
    /**
     * @returns {Uint32Array}
     */
    get div_indices() {
        const ret = wasm.cipherbresult_div_indices(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    get div_kinds() {
        const ret = wasm.cipherbresult_div_kinds(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Float64Array}
     */
    get wt1() {
        const ret = wasm.cipherbresult_wt1(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @returns {Float64Array}
     */
    get wt2() {
        const ret = wasm.cipherbresult_wt2(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
}
if (Symbol.dispose) CipherBResult.prototype[Symbol.dispose] = CipherBResult.prototype.free;

/**
 * Result of NVI/PVI: nvi and pvi series.
 */
export class NviPviResult {
    static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(NviPviResult.prototype);
        obj.__wbg_ptr = ptr;
        NviPviResultFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        NviPviResultFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_nvipviresult_free(ptr, 0);
    }
    /**
     * @returns {Float64Array}
     */
    get nvi() {
        const ret = wasm.nvipviresult_nvi(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @returns {Float64Array}
     */
    get pvi() {
        const ret = wasm.nvipviresult_pvi(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
}
if (Symbol.dispose) NviPviResult.prototype[Symbol.dispose] = NviPviResult.prototype.free;

/**
 * `OpenTrading` WASM module.
 */
export class OpenTradingWasm {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        OpenTradingWasmFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_opentradingwasm_free(ptr, 0);
    }
    /**
     * Hello function for debugging and contact info.
     * @returns {string}
     */
    hello() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.opentradingwasm_hello(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    constructor() {
        const ret = wasm.opentradingwasm_new();
        this.__wbg_ptr = ret >>> 0;
        OpenTradingWasmFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
}
if (Symbol.dispose) OpenTradingWasm.prototype[Symbol.dispose] = OpenTradingWasm.prototype.free;

/**
 * Result of Stochastic RSI: %K and %D series (0–100). None values as NaN.
 */
export class StochRsiResult {
    static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(StochRsiResult.prototype);
        obj.__wbg_ptr = ptr;
        StochRsiResultFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        StochRsiResultFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_stochrsiresult_free(ptr, 0);
    }
    /**
     * @returns {Float64Array}
     */
    get d() {
        const ret = wasm.stochrsiresult_d(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @returns {Float64Array}
     */
    get k() {
        const ret = wasm.stochrsiresult_k(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
}
if (Symbol.dispose) StochRsiResult.prototype[Symbol.dispose] = StochRsiResult.prototype.free;

/**
 * Result of ADX: adx, plusDi, minusDi (invalid bars as NaN).
 */
export class WasmAdx {
    static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(WasmAdx.prototype);
        obj.__wbg_ptr = ptr;
        WasmAdxFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WasmAdxFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_wasmadx_free(ptr, 0);
    }
    /**
     * @returns {Float64Array}
     */
    get adx() {
        const ret = wasm.wasmadx_adx(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @returns {Float64Array}
     */
    get minus_di() {
        const ret = wasm.wasmadx_minus_di(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @returns {Float64Array}
     */
    get plus_di() {
        const ret = wasm.wasmadx_plus_di(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
}
if (Symbol.dispose) WasmAdx.prototype[Symbol.dispose] = WasmAdx.prototype.free;

/**
 * Result of Bollinger Bands: upper, middle, lower (invalid bars as NaN).
 */
export class WasmBollinger {
    static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(WasmBollinger.prototype);
        obj.__wbg_ptr = ptr;
        WasmBollingerFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WasmBollingerFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_wasmbollinger_free(ptr, 0);
    }
    /**
     * @returns {Float64Array}
     */
    get lower() {
        const ret = wasm.wasmbollinger_lower(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @returns {Float64Array}
     */
    get middle() {
        const ret = wasm.wasmbollinger_middle(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @returns {Float64Array}
     */
    get upper() {
        const ret = wasm.wasmbollinger_upper(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
}
if (Symbol.dispose) WasmBollinger.prototype[Symbol.dispose] = WasmBollinger.prototype.free;

/**
 * WASM-compatible Heikin Ashi candle.
 */
export class WasmHeikinAshi {
    static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(WasmHeikinAshi.prototype);
        obj.__wbg_ptr = ptr;
        WasmHeikinAshiFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WasmHeikinAshiFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_wasmheikinashi_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    get close() {
        const ret = wasm.wasmheikinashi_close(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get high() {
        const ret = wasm.wasmheikinashi_high(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get low() {
        const ret = wasm.wasmheikinashi_low(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get open() {
        const ret = wasm.wasmheikinashi_open(this.__wbg_ptr);
        return ret;
    }
}
if (Symbol.dispose) WasmHeikinAshi.prototype[Symbol.dispose] = WasmHeikinAshi.prototype.free;

/**
 * WASM-compatible MACD point.
 */
export class WasmMacd {
    static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(WasmMacd.prototype);
        obj.__wbg_ptr = ptr;
        WasmMacdFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WasmMacdFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_wasmmacd_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    get histogram() {
        const ret = wasm.wasmheikinashi_low(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get macd() {
        const ret = wasm.wasmheikinashi_open(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get signal() {
        const ret = wasm.wasmheikinashi_high(this.__wbg_ptr);
        return ret;
    }
}
if (Symbol.dispose) WasmMacd.prototype[Symbol.dispose] = WasmMacd.prototype.free;

/**
 * WASM-compatible OHLCV data.
 */
export class WasmOhlcv {
    static __unwrap(jsValue) {
        if (!(jsValue instanceof WasmOhlcv)) {
            return 0;
        }
        return jsValue.__destroy_into_raw();
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WasmOhlcvFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_wasmohlcv_free(ptr, 0);
    }
    /**
     * @param {number} open
     * @param {number} high
     * @param {number} low
     * @param {number} close
     * @param {number} volume
     */
    constructor(open, high, low, close, volume) {
        const ret = wasm.wasmohlcv_new(open, high, low, close, volume);
        this.__wbg_ptr = ret >>> 0;
        WasmOhlcvFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
}
if (Symbol.dispose) WasmOhlcv.prototype[Symbol.dispose] = WasmOhlcv.prototype.free;

/**
 * WASM-compatible Renko brick.
 */
export class WasmRenkoBrick {
    static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(WasmRenkoBrick.prototype);
        obj.__wbg_ptr = ptr;
        WasmRenkoBrickFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WasmRenkoBrickFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_wasmrenkobrick_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    get close() {
        const ret = wasm.wasmheikinashi_close(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get high() {
        const ret = wasm.wasmheikinashi_high(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get low() {
        const ret = wasm.wasmheikinashi_low(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get open() {
        const ret = wasm.wasmheikinashi_open(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get source_index() {
        const ret = wasm.wasmrenkobrick_source_index(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {boolean}
     */
    get up() {
        const ret = wasm.wasmrenkobrick_up(this.__wbg_ptr);
        return ret !== 0;
    }
}
if (Symbol.dispose) WasmRenkoBrick.prototype[Symbol.dispose] = WasmRenkoBrick.prototype.free;

/**
 * Calculate Accumulation/Distribution.
 * @param {WasmOhlcv[]} ohlcv
 * @returns {Float64Array}
 */
export function calculate_accumulation_distribution(ohlcv) {
    const ptr0 = passArrayJsValueToWasm0(ohlcv, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.calculate_accumulation_distribution(ptr0, len0);
    var v2 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v2;
}

/**
 * Calculate ADX with +DI and -DI. Invalid bars as NaN (+DI/-DI before period-1, ADX before 2*period-2).
 * @param {Float64Array} high
 * @param {Float64Array} low
 * @param {Float64Array} close
 * @param {number} period
 * @returns {WasmAdx}
 */
export function calculate_adx(high, low, close, period) {
    const ptr0 = passArrayF64ToWasm0(high, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF64ToWasm0(low, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF64ToWasm0(close, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ret = wasm.calculate_adx(ptr0, len0, ptr1, len1, ptr2, len2, period);
    return WasmAdx.__wrap(ret);
}

/**
 * Calculate ATR. Invalid bars (first period-1) as NaN.
 * @param {Float64Array} high
 * @param {Float64Array} low
 * @param {Float64Array} close
 * @param {number} period
 * @returns {Float64Array}
 */
export function calculate_atr(high, low, close, period) {
    const ptr0 = passArrayF64ToWasm0(high, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF64ToWasm0(low, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF64ToWasm0(close, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ret = wasm.calculate_atr(ptr0, len0, ptr1, len1, ptr2, len2, period);
    var v4 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v4;
}

/**
 * Calculate Bollinger Bands. Invalid bars (before period) have NaN.
 * @param {Float64Array} closes
 * @param {number} period
 * @param {number} mult
 * @returns {WasmBollinger}
 */
export function calculate_bollinger(closes, period, mult) {
    const ptr0 = passArrayF64ToWasm0(closes, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.calculate_bollinger(ptr0, len0, period, mult);
    return WasmBollinger.__wrap(ret);
}

/**
 * Breakout indicator: 1.0 (up break), -1.0 (down break), 0.0 (none), NaN for bars before period.
 * `smooth_bars`: 1 = raw signal; >= 2 = moving average over last `smooth_bars` bars for a smoother line.
 * @param {Float64Array} high
 * @param {Float64Array} low
 * @param {Float64Array} close
 * @param {number} period
 * @param {number} smooth_bars
 * @returns {Float64Array}
 */
export function calculate_breakout(high, low, close, period, smooth_bars) {
    const ptr0 = passArrayF64ToWasm0(high, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF64ToWasm0(low, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF64ToWasm0(close, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ret = wasm.calculate_breakout(ptr0, len0, ptr1, len1, ptr2, len2, period, smooth_bars);
    var v4 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v4;
}

/**
 * VMC Cipher B style: `WaveTrend` oscillator + pivot-based divergence detection.
 * @param {WasmOhlcv[]} ohlcv
 * @returns {CipherBResult}
 */
export function calculate_cipher_b(ohlcv) {
    const ptr0 = passArrayJsValueToWasm0(ohlcv, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.calculate_cipher_b(ptr0, len0);
    return CipherBResult.__wrap(ret);
}

/**
 * Calculate Chaikin Money Flow. NaN for bars before period.
 * @param {WasmOhlcv[]} ohlcv
 * @param {number} period
 * @returns {Float64Array}
 */
export function calculate_cmf(ohlcv, period) {
    const ptr0 = passArrayJsValueToWasm0(ohlcv, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.calculate_cmf(ptr0, len0, period);
    var v2 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v2;
}

/**
 * Calculate Ease of Movement. NaN for bars before period.
 * @param {WasmOhlcv[]} ohlcv
 * @param {number} period
 * @returns {Float64Array}
 */
export function calculate_eom(ohlcv, period) {
    const ptr0 = passArrayJsValueToWasm0(ohlcv, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.calculate_eom(ptr0, len0, period);
    var v2 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v2;
}

/**
 * Calculate Heikin Ashi candles from OHLCV data.
 * @param {WasmOhlcv[]} ohlcv
 * @returns {WasmHeikinAshi[]}
 */
export function calculate_heikin_ashi(ohlcv) {
    const ptr0 = passArrayJsValueToWasm0(ohlcv, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.calculate_heikin_ashi(ptr0, len0);
    var v2 = getArrayJsValueFromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * Calculate MACD from close prices.
 * @param {Float64Array} closes
 * @param {number} fast
 * @param {number} slow
 * @param {number} signal
 * @returns {WasmMacd[]}
 */
export function calculate_macd(closes, fast, slow, signal) {
    const ptr0 = passArrayF64ToWasm0(closes, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.calculate_macd(ptr0, len0, fast, slow, signal);
    var v2 = getArrayJsValueFromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * Calculate MFI from OHLCV data.
 * Returns `Vec<f64>` where `None` values are represented as NaN.
 * @param {WasmOhlcv[]} ohlcv
 * @param {number} period
 * @returns {Float64Array}
 */
export function calculate_mfi(ohlcv, period) {
    const ptr0 = passArrayJsValueToWasm0(ohlcv, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.calculate_mfi(ptr0, len0, period);
    var v2 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v2;
}

/**
 * Calculate Negative Volume Index and Positive Volume Index.
 * @param {WasmOhlcv[]} ohlcv
 * @returns {NviPviResult}
 */
export function calculate_nvi_pvi(ohlcv) {
    const ptr0 = passArrayJsValueToWasm0(ohlcv, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.calculate_nvi_pvi(ptr0, len0);
    return NviPviResult.__wrap(ret);
}

/**
 * Calculate On-Balance Volume.
 * @param {WasmOhlcv[]} ohlcv
 * @returns {Float64Array}
 */
export function calculate_obv(ohlcv) {
    const ptr0 = passArrayJsValueToWasm0(ohlcv, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.calculate_obv(ptr0, len0);
    var v2 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v2;
}

/**
 * Calculate performance periods (1D, 1W, 1M, 3M, 6M, 1Y) from daily closes.
 * Returns an array of length 6 in this fixed order, with NaN for missing periods.
 * @param {Float64Array} closes
 * @returns {Float64Array}
 */
export function calculate_performance_periods(closes) {
    const ptr0 = passArrayF64ToWasm0(closes, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.calculate_performance_periods(ptr0, len0);
    var v2 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v2;
}

/**
 * Calculate ATR-based Renko bricks from OHLCV data (ATR Renko).
 * @param {WasmOhlcv[]} ohlcv
 * @param {number} atr_period
 * @returns {WasmRenkoBrick[]}
 */
export function calculate_renko_atr(ohlcv, atr_period) {
    const ptr0 = passArrayJsValueToWasm0(ohlcv, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.calculate_renko_atr(ptr0, len0, atr_period);
    var v2 = getArrayJsValueFromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * Calculate Renko bricks with a fixed box size.
 * @param {WasmOhlcv[]} ohlcv
 * @param {number} brick_size
 * @param {number} start_index
 * @returns {WasmRenkoBrick[]}
 */
export function calculate_renko_box(ohlcv, brick_size, start_index) {
    const ptr0 = passArrayJsValueToWasm0(ohlcv, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.calculate_renko_box(ptr0, len0, brick_size, start_index);
    var v2 = getArrayJsValueFromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * Calculate RSI from close prices.
 * Returns `Vec<f64>` where `None` values are represented as NaN.
 * @param {Float64Array} closes
 * @param {number} period
 * @returns {Float64Array}
 */
export function calculate_rsi(closes, period) {
    const ptr0 = passArrayF64ToWasm0(closes, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.calculate_rsi(ptr0, len0, period);
    var v2 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v2;
}

/**
 * Calculate Stochastic RSI from close prices.
 * Default-style params: `rsi_period`=14, `stoch_period`=14, `smooth_k`=3, `smooth_d`=3.
 * @param {Float64Array} closes
 * @param {number} rsi_period
 * @param {number} stoch_period
 * @param {number} smooth_k
 * @param {number} smooth_d
 * @returns {StochRsiResult}
 */
export function calculate_stoch_rsi(closes, rsi_period, stoch_period, smooth_k, smooth_d) {
    const ptr0 = passArrayF64ToWasm0(closes, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.calculate_stoch_rsi(ptr0, len0, rsi_period, stoch_period, smooth_k, smooth_d);
    return StochRsiResult.__wrap(ret);
}

/**
 * Calculate Volume Price Trend.
 * @param {WasmOhlcv[]} ohlcv
 * @returns {Float64Array}
 */
export function calculate_vpt(ohlcv) {
    const ptr0 = passArrayJsValueToWasm0(ohlcv, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.calculate_vpt(ptr0, len0);
    var v2 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v2;
}

/**
 * Calculate VWAP. `times_utc_sec`: bar timestamps in seconds (UTC); used to reset session by day. If empty or length mismatch, single session.
 * @param {WasmOhlcv[]} ohlcv
 * @param {Float64Array} times_utc_sec
 * @returns {Float64Array}
 */
export function calculate_vwap(ohlcv, times_utc_sec) {
    const ptr0 = passArrayJsValueToWasm0(ohlcv, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF64ToWasm0(times_utc_sec, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.calculate_vwap(ptr0, len0, ptr1, len1);
    var v3 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v3;
}

/**
 * Compute change and `change_pct` from `last_price` and reference price (fixed = UTC midnight).
 * Returns [change, `change_pct`]. If reference is 0 or non-finite, returns [0.0, 0.0].
 * @param {number} last_price
 * @param {number} price_at_utc_midnight
 * @returns {Float64Array}
 */
export function compute_24h_change(last_price, price_at_utc_midnight) {
    const ret = wasm.compute_24h_change(last_price, price_at_utc_midnight);
    var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v1;
}

/**
 * Detect reversal pattern on one bar. `pattern_flags`: bit0 engulfing, bit1 hammer, bit2 doji.
 * Returns 0 none, 1 bull engulf, 2 bear engulf, 3 hammer, 4 shooting star, 5 doji.
 * @param {Float64Array} open
 * @param {Float64Array} high
 * @param {Float64Array} low
 * @param {Float64Array} close
 * @param {Float64Array} volume
 * @param {number} index
 * @param {number} pattern_flags
 * @returns {number}
 */
export function detect_reversal_bar(open, high, low, close, volume, index, pattern_flags) {
    const ptr0 = passArrayF64ToWasm0(open, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF64ToWasm0(high, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF64ToWasm0(low, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArrayF64ToWasm0(close, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ptr4 = passArrayF64ToWasm0(volume, wasm.__wbindgen_malloc);
    const len4 = WASM_VECTOR_LEN;
    const ret = wasm.detect_reversal_bar(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, index, pattern_flags);
    return ret;
}

function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg___wbindgen_string_get_72fb696202c56729: function(arg0, arg1) {
            const obj = arg1;
            const ret = typeof(obj) === 'string' ? obj : undefined;
            var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            var len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg___wbindgen_throw_be289d5034ed271b: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbg_atob_d30adeaf1ac5d842: function(arg0, arg1) {
            let deferred0_0;
            let deferred0_1;
            try {
                deferred0_0 = arg0;
                deferred0_1 = arg1;
                const ret = window.atob(getStringFromWasm0(arg0, arg1));
                return ret;
            } finally {
                wasm.__wbindgen_free(deferred0_0, deferred0_1, 1);
            }
        },
        __wbg_log_e2d8a81328a3f468: function(arg0, arg1) {
            let deferred0_0;
            let deferred0_1;
            try {
                deferred0_0 = arg0;
                deferred0_1 = arg1;
                console.log(getStringFromWasm0(arg0, arg1));
            } finally {
                wasm.__wbindgen_free(deferred0_0, deferred0_1, 1);
            }
        },
        __wbg_wasmheikinashi_new: function(arg0) {
            const ret = WasmHeikinAshi.__wrap(arg0);
            return ret;
        },
        __wbg_wasmmacd_new: function(arg0) {
            const ret = WasmMacd.__wrap(arg0);
            return ret;
        },
        __wbg_wasmohlcv_unwrap: function(arg0) {
            const ret = WasmOhlcv.__unwrap(arg0);
            return ret;
        },
        __wbg_wasmrenkobrick_new: function(arg0) {
            const ret = WasmRenkoBrick.__wrap(arg0);
            return ret;
        },
        __wbindgen_init_externref_table: function() {
            const table = wasm.__wbindgen_externrefs;
            const offset = table.grow(4);
            table.set(0, undefined);
            table.set(offset + 0, undefined);
            table.set(offset + 1, null);
            table.set(offset + 2, true);
            table.set(offset + 3, false);
        },
    };
    return {
        __proto__: null,
        "./open_trading_wasm_bg.js": import0,
    };
}

const CipherBResultFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_cipherbresult_free(ptr >>> 0, 1));
const NviPviResultFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_nvipviresult_free(ptr >>> 0, 1));
const OpenTradingWasmFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_opentradingwasm_free(ptr >>> 0, 1));
const StochRsiResultFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_stochrsiresult_free(ptr >>> 0, 1));
const WasmAdxFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_wasmadx_free(ptr >>> 0, 1));
const WasmBollingerFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_wasmbollinger_free(ptr >>> 0, 1));
const WasmHeikinAshiFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_wasmheikinashi_free(ptr >>> 0, 1));
const WasmMacdFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_wasmmacd_free(ptr >>> 0, 1));
const WasmOhlcvFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_wasmohlcv_free(ptr >>> 0, 1));
const WasmRenkoBrickFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_wasmrenkobrick_free(ptr >>> 0, 1));

function addToExternrefTable0(obj) {
    const idx = wasm.__externref_table_alloc();
    wasm.__wbindgen_externrefs.set(idx, obj);
    return idx;
}

function getArrayF64FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat64ArrayMemory0().subarray(ptr / 8, ptr / 8 + len);
}

function getArrayJsValueFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    const mem = getDataViewMemory0();
    const result = [];
    for (let i = ptr; i < ptr + 4 * len; i += 4) {
        result.push(wasm.__wbindgen_externrefs.get(mem.getUint32(i, true)));
    }
    wasm.__externref_drop_slice(ptr, len);
    return result;
}

function getArrayU32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayU8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

let cachedDataViewMemory0 = null;
function getDataViewMemory0() {
    if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || (cachedDataViewMemory0.buffer.detached === undefined && cachedDataViewMemory0.buffer !== wasm.memory.buffer)) {
        cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
    }
    return cachedDataViewMemory0;
}

let cachedFloat64ArrayMemory0 = null;
function getFloat64ArrayMemory0() {
    if (cachedFloat64ArrayMemory0 === null || cachedFloat64ArrayMemory0.byteLength === 0) {
        cachedFloat64ArrayMemory0 = new Float64Array(wasm.memory.buffer);
    }
    return cachedFloat64ArrayMemory0;
}

function getStringFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return decodeText(ptr, len);
}

let cachedUint32ArrayMemory0 = null;
function getUint32ArrayMemory0() {
    if (cachedUint32ArrayMemory0 === null || cachedUint32ArrayMemory0.byteLength === 0) {
        cachedUint32ArrayMemory0 = new Uint32Array(wasm.memory.buffer);
    }
    return cachedUint32ArrayMemory0;
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function isLikeNone(x) {
    return x === undefined || x === null;
}

function passArrayF64ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 8, 8) >>> 0;
    getFloat64ArrayMemory0().set(arg, ptr / 8);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passArrayJsValueToWasm0(array, malloc) {
    const ptr = malloc(array.length * 4, 4) >>> 0;
    for (let i = 0; i < array.length; i++) {
        const add = addToExternrefTable0(array[i]);
        getDataViewMemory0().setUint32(ptr + 4 * i, add, true);
    }
    WASM_VECTOR_LEN = array.length;
    return ptr;
}

function passStringToWasm0(arg, malloc, realloc) {
    if (realloc === undefined) {
        const buf = cachedTextEncoder.encode(arg);
        const ptr = malloc(buf.length, 1) >>> 0;
        getUint8ArrayMemory0().subarray(ptr, ptr + buf.length).set(buf);
        WASM_VECTOR_LEN = buf.length;
        return ptr;
    }

    let len = arg.length;
    let ptr = malloc(len, 1) >>> 0;

    const mem = getUint8ArrayMemory0();

    let offset = 0;

    for (; offset < len; offset++) {
        const code = arg.charCodeAt(offset);
        if (code > 0x7F) break;
        mem[ptr + offset] = code;
    }
    if (offset !== len) {
        if (offset !== 0) {
            arg = arg.slice(offset);
        }
        ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
        const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
        const ret = cachedTextEncoder.encodeInto(arg, view);

        offset += ret.written;
        ptr = realloc(ptr, len, offset, 1) >>> 0;
    }

    WASM_VECTOR_LEN = offset;
    return ptr;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(ptr, len) {
    numBytesDecoded += len;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
        cachedTextDecoder.decode();
        numBytesDecoded = len;
    }
    return cachedTextDecoder.decode(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

const cachedTextEncoder = new TextEncoder();

if (!('encodeInto' in cachedTextEncoder)) {
    cachedTextEncoder.encodeInto = function (arg, view) {
        const buf = cachedTextEncoder.encode(arg);
        view.set(buf);
        return {
            read: arg.length,
            written: buf.length
        };
    };
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasm;
function __wbg_finalize_init(instance, module) {
    wasm = instance.exports;
    wasmModule = module;
    cachedDataViewMemory0 = null;
    cachedFloat64ArrayMemory0 = null;
    cachedUint32ArrayMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    wasm.__wbindgen_start();
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = module.ok && expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;


    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = new URL('open_trading_wasm_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
