<!-- Copyright (c) 2026 Interchouette-ITC -->
<!-- SPDX-License-Identifier: BUSL-1.1 -->

# OpenTrading Backend

Rust backend workspace for open-trading: exchange API clients, LLM integration, HTTP API server, and shared technical indicators.

## Workspace Structure

```
backend/
├── Cargo.toml          # Workspace configuration
├── crates/
│   ├── indicators/     # Shared technical indicator calculations (Heikin Ashi, MACD, RSI, MFI)
│   ├── exchange/      # Binance and KuCoin API clients
│   ├── llm/           # LLM client with multi-provider support (Ollama, OpenAI, Anthropic)
│   ├── api/           # HTTP API server (Actix) - used by NestJS
│   ├── database/      # Database access
│   ├── mcp/           # MCP server and tools
│   └── shared/        # Shared backend types
└── ../docker/         # PostgreSQL initialization and roles
```

## Crates

### `open-trading-indicators`

Shared technical indicator calculations used by both backend (Rust) and frontend (WASM).

- **Heikin Ashi**: Candle transformation for trend visualization
- **MACD**: Moving Average Convergence Divergence (fast=12, slow=26, signal=9)
- **RSI**: Relative Strength Index (default period 14)
- **MFI**: Money Flow Index (default period 14)

**No external dependencies** - pure Rust calculations for WASM compatibility.

### `open-trading-exchange`

Exchange API clients for market data.

- **BinanceClient**: Spot API client
  - `ticker_24h()` - 24h statistics
  - `klines()` - OHLCV candles
  - `usdt_symbols()` - USDT pair list
- **KucoinClient**: Spot API client (same methods)

### `open-trading-llm`

Multi-provider LLM client with per-request routing.

- **Providers**: Ollama (local), OpenAI, Anthropic Claude
- **Trait**: `LlmClient` - provider-agnostic interface
- **Router**: `LlmRouter` - backend decides which provider/model per request
- **Future**: Support for fine-tuned models (-fin models)

### `open-trading-api`

HTTP API server exposing endpoints for NestJS.

- **Framework**: Actix-web
- **Optional screener:** Cargo feature `screener` (Git dependency on
  `tvscreener-rs`, off by default).
- **Endpoints**:
  - `GET /health` - Health check (verifies PostgreSQL if connected)
  - `GET /markets` - 24h ticker data from Binance
- **Database**: PostgreSQL required (via `POSTGRES_*` env vars); API will not start without it
- **CORS**: Enabled for frontend access

## Building

```bash
# Build all crates
cargo build

# Build release (optimized for size)
cargo build --release

# Run the API server (default binary)
cargo run

# Run specific crate
cargo run -p open-trading-api
```

## Configuration

### Environment Variables

- **Database**: required env vars
  - `POSTGRES_HOST` - Database host (e.g. `localhost`)
  - `POSTGRES_PORT` - Port (e.g. `5433`)
  - `POSTGRES_NAME` - Database name (e.g. `open_trading`)
  - `POSTGRES_USER_API` - API DB user (e.g. `rust_api`)
  - `POSTGRES_PASSWORD_API` - API DB password (e.g. `dev-secret-rust-api`)
  - `POSTGRES_SSLMODE` - Optional; `disable` for local, `require` for SSL (default: `disable`)
- **API server:** `ADDR` (default: `localhost`), `PORT` (default: `2000`)
- **MCP HTTP server** (when run with `--http`): `MCP_ADDR` (default: `localhost`), `MCP_PORT` (default: `8181`)
- **Product MCP backends** (for tools that call Nest/Rust): `OT_NEST_URL` (default `http://localhost:3000`), `OT_RUST_URL` (default `http://localhost:2000`), optional `OT_NEST_SESSION` (Cookie header)

Add-a-tool recipe: [`crates/mcp/README.md`](crates/mcp/README.md)
(public tools in `tool_catalog.rs`).

After changing MCP tools, rebuild the binary and restart your MCP client.

### Testing the MCP server

**MCP clients (stdio)**

Build the binary from the repository root:

```sh
cd backend && cargo build --locked --bin open-trading-mcp
```

In Cursor or Claude Desktop, add a server entry to the client's MCP
configuration. Use the absolute path to the built binary, including `.exe` on
Windows:

```json
{
  "mcpServers": {
    "open-trading-mcp": {
      "command": "/absolute/path/to/open-trading/backend/target/debug/open-trading-mcp",
      "env": {
        "OT_RUST_URL": "http://localhost:2000",
        "OT_NEST_URL": "http://localhost:3000"
      }
    }
  }
}
```

The Rust and Nest URLs default to the values above. Set `OT_NEST_SESSION` if
the tools need a shared Nest cookie. Restart the MCP client after rebuilding.

**Easiest interactive: MCP Inspector (HTTP)**

1. Start the MCP server in HTTP mode:

   ```bash
   make run-mcp-http
   ```

   Server listens on `http://localhost:8181` (or `MCP_ADDR:MCP_PORT` from env).

2. Open [MCP Inspector](https://inspector.mcp-use.com/) (or run `npx @modelcontextprotocol/inspector`).

3. In the Connect panel: set transport to **Streamable HTTP**, URL to `http://localhost:8181`, then **Connect**.

4. Use the **Tools** tab to list and run tools. Live `feed_snapshot` / `market_orderbook` need the Rust API up (`OT_RUST_URL`). Alerts/watchlists need Nest (`OT_NEST_URL`). Set `MCP_CORS_ENABLED=true` when using the hosted Inspector so the browser can call the server.

**Stdio (manual)**

- Run `make run-mcp` or point your client at the built binary (stdio). No URL.

**Automated smoke (host hybrid)**

```bash
bash make/mcp/smoke-product-mcp.sh
```

Builds the binary, checks the catalog, then runs one live call per domain (markets, plan, pattern validation, alerts, watchlists).

**Protocol detail (HTTP)**

The streamable HTTP transport requires: (1) `initialize` → response with `Mcp-Session-Id`; (2) client sends `notifications/initialized` with that header; (3) then `tools/list` or `tools/call` with the same header. Session lifetime is tied to the first response connection, so separate `curl` calls often get "Session not found"; use Inspector or another client that keeps the connection open.

**Docker (HTTP MCP on by default, localhost only on host)**

In-app chat uses stdio MCP inside the API process (`MCP_ENABLED=true`). HTTP MCP for Inspector/Cursor is on in dev and prod; the host bind is **127.0.0.1 only** (not `0.0.0.0`).

| Mode                          | UI (host) | MCP HTTP (host → container) |
| ----------------------------- | --------- | --------------------------- |
| Dev (`make docker-run-dev`)   | 8080 → 80 | **127.0.0.1:8181 → 81**     |
| Prod (`make docker-run-prod`) | 80 → 80   | **127.0.0.1:81 → 81**       |

```bash
make docker-run-dev
# MCP Inspector → http://127.0.0.1:8181
```

Set `MCP_HTTP_ENABLED=false` only if you want to skip the HTTP listener entirely.

### Database Setup

1. Start PostgreSQL (schema from [`docker/init.sql`](../docker/init.sql)):

   ```bash
   make docker-run
   ```

2. Set database config (required). Use `backend/.env` (or export the vars) and set `POSTGRES_PASSWORD_API`:

   ```bash
   export POSTGRES_HOST=localhost
   export POSTGRES_PORT=5433
   export POSTGRES_NAME=open_trading
   export POSTGRES_USER_API=rust_api
   export POSTGRES_PASSWORD_API=dev-secret-rust-api
   export POSTGRES_SSLMODE=disable
   ```

   The API loads `.env` via dotenvy when started from the backend directory.

## Development

### Running Tests

```bash
# All tests
cargo test

# Specific crate
cargo test -p open-trading-indicators
```

### Linting

```bash
cargo clippy -- -D warnings
```

### Workspace Dependencies

Common dependencies are shared via `[workspace.dependencies]`:

- `serde`, `serde_json` - Serialization
- `tracing`, `tracing-subscriber` - Logging
- `thiserror` - Error handling
- `config`, `toml`, `dotenvy` - Configuration
- `strum` - Enum utilities

Crates reference these with `workspace = true`:

```toml
[dependencies]
serde = { workspace = true }
```

## Architecture

- **Backend (Rust)**: HTTP API server, exchange clients, LLM routing
- **Frontend (WASM)**: Compiles `indicators` crate to WASM for client-side calculations
- **Shared Logic**: `indicators` crate used by both backend and WASM (same code, different compilation targets)

## Database Schema

See `sql/init.sql` for:

- Roles: `rust_api` (owner), `web_user` (PostgREST), `authenticator`
- Tables: `watchlists`, `conversations`
- Grants: `web_user` has SELECT/INSERT/UPDATE/DELETE on all tables

## Next Steps

- [ ] Add watchlist endpoints (`GET /api/watchlist`, `POST /api/watchlist`, etc.)
- [ ] Add LLM chat endpoint (`POST /api/llm/chat`)
- [ ] Implement caching layer for market data
- [ ] Add rate limiting and retry logic for exchange APIs
- [ ] Set up docker-compose.yml for PostgreSQL + PostgREST
