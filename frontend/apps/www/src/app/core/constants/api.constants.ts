// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

const NEST_ORIGIN = 'http://localhost:3000';
export const RUST_ORIGIN = 'http://localhost:2000';
const RUST_WS_ORIGIN = 'ws://localhost:2000';

/** Whether is electron. */
export function isElectron(): boolean {
  if (typeof globalThis === 'undefined' || !('location' in globalThis)) {
    return false;
  }
  const loc = (globalThis as Window & typeof globalThis).location;
  return loc.protocol === 'file:' || loc.origin?.startsWith('file://') === true;
}

/** Whether the UI runs inside a Tauri webview (sync; must work at module load). */
export function isTauriShell(): boolean {
  if (typeof globalThis === 'undefined') {
    return false;
  }
  return '__TAURI_INTERNALS__' in globalThis;
}

/** Whether the UI runs in a desktop shell (Electron file: or Tauri). */
export function isDesktopShell(): boolean {
  return isElectron() || isTauriShell();
}

/** Resolves the Electron entry document URL (always index.html). */
function electronDocumentBaseUrl(): string {
  const withoutHash = window.location.href.split('#')[0];
  if (withoutHash.endsWith('.html')) {
    return withoutHash.slice(0, withoutHash.lastIndexOf('/') + 1);
  }
  return withoutHash.endsWith('/') ? withoutHash : `${withoutHash}/`;
}

/** Resolves bundled static asset paths for web and Electron file:// loads. */
export function resolveBundledAssetUrl(path: string): string {
  const normalized = path.replace(/^\//, '');
  if (isElectron()) {
    return new URL(normalized, electronDocumentBaseUrl()).href;
  }
  const base = document.querySelector('base')?.getAttribute('href') ?? '/';
  return new URL(normalized, new URL(base, window.location.origin)).href;
}

/** Resolves the Electron entry document URL (always index.html). */
function electronIndexHtmlUrl(): string {
  const withoutHash = window.location.href.split('#')[0];
  if (withoutHash.endsWith('.html')) {
    return withoutHash;
  }
  const dir = withoutHash.endsWith('/') ? withoutHash : `${withoutHash}/`;
  return `${dir}index.html`;
}

/** Builds a full URL for an app route (popup windows, links). Uses hash routing in desktop shells. */
export function buildAppRouteUrl(route: string): string {
  const normalized = route.replace(/^\//, '');
  const loc = window.location;
  if (isDesktopShell()) {
    const withoutHash = loc.href.split('#')[0];
    if (loc.protocol === 'file:') {
      return `${electronIndexHtmlUrl()}#/${normalized}`;
    }
    return `${withoutHash}#/${normalized}`;
  }
  const base = document.querySelector('base')?.getAttribute('href') ?? '/';
  const path = `${base.replace(/\/$/, '')}/${normalized}`;
  return new URL(path, loc.origin).href;
}

/** Target origin for postMessage between main and popup windows. */
export function postMessageTargetOrigin(): string {
  const origin = window.location.origin;
  if (
    window.location.protocol === 'file:' &&
    (origin === 'null' || origin === '')
  ) {
    return '*';
  }
  return origin;
}

/** Returns whether an incoming postMessage origin is from this app (main or popup). */
export function acceptsPostMessageOrigin(eventOrigin: string): boolean {
  if (eventOrigin === window.location.origin) {
    return true;
  }
  if (window.location.protocol === 'file:' && eventOrigin === 'null') {
    return true;
  }
  return false;
}

/** Base path for the Nest BFF (watchlist, conversations, trading-plans). */
export const API_PREFIX = isDesktopShell() ? `${NEST_ORIGIN}/api` : '/api';

/** Base path for the Rust trading/LLM backend (proxy target in dev). */
export const TRADING_PREFIX = isDesktopShell() ? RUST_ORIGIN : '/trading';

/** Resolves a stream path to a WebSocket URL (file:// origin has no host). */
export function resolveStreamWebSocketUrl(streamPath: string): string {
  if (/^wss?:\/\//.test(streamPath)) {
    return streamPath;
  }
  if (isDesktopShell()) {
    const rustPath = streamPath.startsWith('/trading/')
      ? streamPath.slice('/trading'.length)
      : streamPath;
    return `${RUST_WS_ORIGIN}${rustPath}`;
  }
  const loc = (globalThis as Window & typeof globalThis).location;
  const protocol = loc.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${loc.host}${streamPath}`;
}

/** Minimum symbol search length before calling the markets search API. */
export const MIN_SYMBOL_SEARCH_LENGTH = 3;

/** WebSocket path for OHLC candle stream. */
export const OHLC_STREAM_PATH = '/trading/markets/ohlc/stream';

/** WebSocket path for watchlist price stream. */
export const WATCHLIST_STREAM_PATH = '/trading/watchlist/stream';

/** WebSocket path for order book depth stream. */
export const ORDERBOOK_STREAM_PATH = '/trading/markets/orderbook/stream';

/** WebSocket path for LLM chat streaming (typing effect). */
export const LLM_CHAT_STREAM_PATH = '/trading/llm/chat/stream';

/** Debounce (ms) for symbol search input before calling search API. */
export const SYMBOL_SEARCH_DEBOUNCE_MS = 300;

/** Interval (ms) for UTC clock display in header. */
export const UTC_CLOCK_INTERVAL_MS = 1000;

/** WebSocket reconnect interval while a stream subscription is active (ms). */
export const STREAM_RECONNECT_INTERVAL_MS = 15_000;
