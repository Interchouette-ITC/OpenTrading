// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Replaces `window.WebSocket` for `/trading/` stream URLs with a FakeWebSocket
 * that replies with synthetic snapshots (OHLC / orderbook / watchlist).
 *
 * Kill switch: same as REST stubs — `CYPRESS_liveMarkets=1` / `--env liveMarkets=1`.
 * Non-`/trading/` sockets use the real WebSocket constructor.
 */

import {
  fakeOhlcCandles,
  fakeTicker,
  isLiveMarketsEnabled,
} from './market-api-stub';

const TRADING_WS_RE = /\/trading\//;

type FakeLevel = { price: number; quantity: number };

export type MarketWsOrderBook = {
  bids: FakeLevel[];
  asks: FakeLevel[];
};

function parseLevels(rows: [string, string][]): FakeLevel[] {
  return rows.map(([price, quantity]) => ({
    price: Number(price),
    quantity: Number(quantity),
  }));
}

const FAKE_BIDS = parseLevels([
  ['64010', '1.2'],
  ['64000', '2.5'],
  ['63990', '0.8'],
]);
const FAKE_ASKS = parseLevels([
  ['64022', '1.1'],
  ['64030', '2.0'],
  ['64040', '0.5'],
]);

type StreamKind = 'ohlc' | 'orderbook' | 'watchlist' | 'llmChat' | 'other';

function streamKindFromUrl(url: string): StreamKind {
  if (url.includes('/markets/ohlc/stream')) return 'ohlc';
  if (url.includes('/markets/orderbook/stream')) return 'orderbook';
  if (url.includes('/watchlist/stream')) return 'watchlist';
  if (url.includes('/llm/chat/stream')) return 'llmChat';
  return 'other';
}

/**
 * Installs FakeWebSocket on `win` for `/trading/` URLs.
 * No-op when live markets are enabled or already installed.
 */
export function installMarketWsStub(
  win: Window,
  orderBook?: MarketWsOrderBook,
): void {
  if (isLiveMarketsEnabled()) {
    return;
  }
  const flagged = win as Window & {
    __otMarketWsStubbed?: boolean;
    __otMarketWsOrderBook?: MarketWsOrderBook;
  };
  if (orderBook) {
    flagged.__otMarketWsOrderBook = orderBook;
  }
  if (flagged.__otMarketWsStubbed) {
    return;
  }
  flagged.__otMarketWsStubbed = true;

  const RealWebSocket = win.WebSocket;

  class FakeTradingWebSocket {
    static readonly CONNECTING = 0;
    static readonly OPEN = 1;
    static readonly CLOSING = 2;
    static readonly CLOSED = 3;

    readonly CONNECTING = 0;
    readonly OPEN = 1;
    readonly CLOSING = 2;
    readonly CLOSED = 3;

    readyState = FakeTradingWebSocket.CONNECTING;
    bufferedAmount = 0;
    extensions = '';
    protocol = '';
    binaryType: BinaryType = 'blob';
    url: string;

    onopen: ((ev: Event) => void) | null = null;
    onmessage: ((ev: MessageEvent) => void) | null = null;
    onerror: ((ev: Event) => void) | null = null;
    onclose: ((ev: CloseEvent) => void) | null = null;

    private readonly kind: StreamKind;
    private readonly listeners = new Map<string, Set<EventListener>>();

    constructor(url: string | URL, _protocols?: string | string[]) {
      this.url = String(url);
      this.kind = streamKindFromUrl(this.url);
      queueMicrotask(() => {
        if (this.readyState !== FakeTradingWebSocket.CONNECTING) return;
        this.readyState = FakeTradingWebSocket.OPEN;
        const ev = new Event('open');
        this.onopen?.(ev);
        this.dispatch('open', ev);
      });
    }

    send(data: string | ArrayBufferLike | Blob | ArrayBufferView): void {
      if (this.readyState !== FakeTradingWebSocket.OPEN) return;
      let text: string;
      if (typeof data === 'string') {
        text = data;
      } else if (data instanceof Blob) {
        return;
      } else {
        text = String(data);
      }
      if (this.kind === 'llmChat') {
        const frames = [
          JSON.stringify({
            type: 'status',
            phase: 'chat',
            model: 'fake-chat-1',
            provider: 'ollama',
          }),
          JSON.stringify({ type: 'chunk', content: 'Hello from stub' }),
          JSON.stringify({ type: 'done' }),
        ];
        frames.forEach((frame, i) => {
          queueMicrotask(() => {
            if (this.readyState !== FakeTradingWebSocket.OPEN) return;
            const ev = new MessageEvent('message', { data: frame });
            this.onmessage?.(ev);
            this.dispatch('message', ev);
          });
          void i;
        });
        return;
      }
      try {
        const payload = JSON.parse(text) as unknown;
        const reply = this.buildReply(payload);
        if (reply == null) return;
        queueMicrotask(() => {
          if (this.readyState !== FakeTradingWebSocket.OPEN) return;
          const ev = new MessageEvent('message', { data: reply });
          this.onmessage?.(ev);
          this.dispatch('message', ev);
        });
      } catch {
        // Ignore non-JSON client frames.
      }
    }

    close(code?: number, reason?: string): void {
      if (
        this.readyState === FakeTradingWebSocket.CLOSING ||
        this.readyState === FakeTradingWebSocket.CLOSED
      ) {
        return;
      }
      this.readyState = FakeTradingWebSocket.CLOSING;
      queueMicrotask(() => {
        this.readyState = FakeTradingWebSocket.CLOSED;
        const ev = new CloseEvent('close', {
          code: code ?? 1000,
          reason: reason ?? '',
          wasClean: true,
        });
        this.onclose?.(ev);
        this.dispatch('close', ev);
      });
    }

    addEventListener(
      type: string,
      listener: EventListenerOrEventListenerObject,
      _options?: boolean | AddEventListenerOptions,
    ): void {
      const fn =
        typeof listener === 'function'
          ? listener
          : (listener as EventListenerObject).handleEvent.bind(listener);
      let set = this.listeners.get(type);
      if (!set) {
        set = new Set();
        this.listeners.set(type, set);
      }
      set.add(fn as EventListener);
    }

    removeEventListener(
      type: string,
      listener: EventListenerOrEventListenerObject,
      _options?: boolean | EventListenerOptions,
    ): void {
      const set = this.listeners.get(type);
      if (!set) return;
      const fn =
        typeof listener === 'function'
          ? listener
          : (listener as EventListenerObject).handleEvent.bind(listener);
      set.delete(fn as EventListener);
    }

    dispatchEvent(event: Event): boolean {
      this.dispatch(event.type, event);
      return true;
    }

    private dispatch(type: string, event: Event): void {
      const set = this.listeners.get(type);
      if (!set) return;
      for (const listener of set) {
        listener.call(this, event);
      }
    }

    private buildReply(payload: unknown): string | null {
      if (this.kind === 'ohlc') {
        const req = payload as { limit?: number };
        const limit =
          typeof req.limit === 'number' && Number.isFinite(req.limit)
            ? req.limit
            : 100;
        return JSON.stringify({
          type: 'snapshot',
          candles: fakeOhlcCandles(limit),
        });
      }
      if (this.kind === 'orderbook') {
        const { bids, asks } = flagged.__otMarketWsOrderBook ?? {
          bids: FAKE_BIDS,
          asks: FAKE_ASKS,
        };
        const sub = payload as {
          symbol?: string;
          exchange_id?: number;
          market_type?: string;
        };
        const symbol =
          typeof sub.symbol === 'string' && sub.symbol.trim()
            ? sub.symbol.trim()
            : 'BTCUSDT';
        const exchangeId =
          typeof sub.exchange_id === 'number' ? sub.exchange_id : 1;
        const marketType =
          typeof sub.market_type === 'string' ? sub.market_type : 'spot';
        return JSON.stringify({
          type: 'orderbook',
          book: {
            symbol,
            exchange_id: exchangeId,
            market_type: marketType,
            bids,
            asks,
            best_bid: bids[0]?.price ?? 64010,
            best_ask: asks[0]?.price ?? 64022,
            updated_at_ms: Date.now(),
            source: 'live',
          },
        });
      }
      if (this.kind === 'watchlist') {
        const items = Array.isArray(payload) ? payload : [];
        const priced = items.map((raw) => {
          const item = raw as {
            symbol?: string;
            exchange_id?: number;
            market_type?: string;
          };
          const symbol =
            typeof item.symbol === 'string' ? item.symbol : 'BTCUSDT';
          const ticker = fakeTicker(symbol);
          return {
            symbol,
            exchange_id:
              typeof item.exchange_id === 'number' ? item.exchange_id : 1,
            market_type:
              typeof item.market_type === 'string' ? item.market_type : 'spot',
            last_price: ticker['last_price'],
            last_price_display: ticker['last_price_display'],
            price_at_utc_midnight: ticker['price_at_utc_midnight'],
            volume: ticker['volume'],
            bid_price: ticker['bid_price'],
            ask_price: ticker['ask_price'],
            extended: {
              rolling_24h_open: ticker['price_at_utc_midnight'],
            },
          };
        });
        return JSON.stringify({ type: 'prices', items: priced });
      }
      return null;
    }
  }

  function PatchedWebSocket(
    this: unknown,
    url: string | URL,
    protocols?: string | string[],
  ): WebSocket {
    if (TRADING_WS_RE.test(String(url))) {
      return new FakeTradingWebSocket(url, protocols) as unknown as WebSocket;
    }
    return protocols != null
      ? new RealWebSocket(url, protocols)
      : new RealWebSocket(url);
  }

  PatchedWebSocket.prototype = RealWebSocket.prototype;
  Object.assign(PatchedWebSocket, RealWebSocket);
  win.WebSocket = PatchedWebSocket as unknown as typeof WebSocket;
}
