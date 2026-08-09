-- Copyright (c) 2026 Interchouette-ITC
-- SPDX-License-Identifier: BUSL-1.1

-- OpenTrading PostgreSQL schema and roles.
-- Tables are owned by rust_api. web_user is used by PostgREST.

-- Roles: create before tables so rust_api can own objects.
-- Passwords will be updated by docker/bootstrap-roles.sql (via bootstrap-roles.sh) from environment variables.
-- Default passwords here (bootstrap script will update them).

DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'rust_api') THEN
        CREATE ROLE rust_api LOGIN PASSWORD 'dev-secret-rust-api';
    END IF;
END
$$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'web_user') THEN
        CREATE ROLE web_user NOLOGIN;
    END IF;
END
$$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticator') THEN
        CREATE ROLE authenticator LOGIN PASSWORD 'dev-secret-postgrest';
    END IF;
END
$$;

GRANT web_user TO authenticator;

-- Default privileges for future tables created by rust_api
ALTER DEFAULT PRIVILEGES FOR ROLE rust_api IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO web_user;

-- Watchlist lists: up to 5 lists per user with colors (color_index 0-4).
-- UNIQUE (user_id, name) and UNIQUE (user_id, color_index) so each user has at most 5 lists (0-4) and list names are distinct.
CREATE TABLE IF NOT EXISTS watchlist_lists (
    id          BIGSERIAL PRIMARY KEY,
    user_id     TEXT NOT NULL DEFAULT 'default',
    name        TEXT NOT NULL,
    color_index INTEGER NOT NULL CHECK (color_index >= 0 AND color_index <= 4),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, name),
    UNIQUE (user_id, color_index)
);
ALTER TABLE watchlist_lists OWNER TO rust_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON watchlist_lists TO web_user;
GRANT USAGE, SELECT ON SEQUENCE watchlist_lists_id_seq TO web_user;

-- Watchlists: user's watched symbols per exchange (exchange_id = Exchange enum discriminant in Rust).
CREATE TABLE IF NOT EXISTS watchlists (
    id          BIGSERIAL PRIMARY KEY,
    user_id     TEXT NOT NULL DEFAULT 'default',
    symbol      TEXT NOT NULL,
    exchange_id BIGINT NOT NULL DEFAULT 1,
    market_type TEXT NOT NULL DEFAULT 'spot',
    list_id     BIGINT REFERENCES watchlist_lists(id) ON DELETE CASCADE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT watchlists_user_symbol_exchange_list_market_key
        UNIQUE (user_id, symbol, exchange_id, list_id, market_type)
);
ALTER TABLE watchlists OWNER TO rust_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON watchlists TO web_user;
GRANT USAGE, SELECT ON SEQUENCE watchlists_id_seq TO web_user;

-- Conversations: one AI chat per (user_id, symbol). Provider/model stored per conversation.
CREATE TABLE IF NOT EXISTS conversations (
    id         BIGSERIAL PRIMARY KEY,
    symbol     TEXT NOT NULL,
    user_id    TEXT NOT NULL DEFAULT 'default',
    provider   TEXT NOT NULL DEFAULT 'ollama',
    model      TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, symbol)
);
ALTER TABLE conversations OWNER TO rust_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON conversations TO web_user;
GRANT USAGE, SELECT ON SEQUENCE conversations_id_seq TO web_user;

-- One row per message; scales to long histories. Context (request_plan, sentiment, timeframe) stored per user turn.
CREATE TABLE IF NOT EXISTS conversation_messages (
    id              BIGSERIAL PRIMARY KEY,
    conversation_id BIGINT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    role            TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
    content         TEXT NOT NULL DEFAULT '' CHECK (length(trim(content)) >= 1),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    request_plan    BOOLEAN,
    sentiment       TEXT,
    timeframe       TEXT,
    has_plan        BOOLEAN,
    llm_model       TEXT,
    llm_trace       JSONB
);
ALTER TABLE conversation_messages ADD COLUMN IF NOT EXISTS llm_model TEXT;
ALTER TABLE conversation_messages ADD COLUMN IF NOT EXISTS llm_trace JSONB;
ALTER TABLE conversation_messages ADD COLUMN IF NOT EXISTS plan_json JSONB;
ALTER TABLE conversation_messages ADD COLUMN IF NOT EXISTS pattern_json JSONB;
ALTER TABLE conversation_messages ADD COLUMN IF NOT EXISTS has_pattern BOOLEAN;
ALTER TABLE conversation_messages ADD COLUMN IF NOT EXISTS pattern_screenshot_json JSONB;
ALTER TABLE conversation_messages ADD COLUMN IF NOT EXISTS pattern_screenshot_rich_json JSONB;
ALTER TABLE conversation_messages ADD COLUMN IF NOT EXISTS pattern_screenshot_ai_json JSONB;
CREATE INDEX IF NOT EXISTS conversation_messages_conversation_id_created_at
    ON conversation_messages (conversation_id, created_at);
ALTER TABLE conversation_messages OWNER TO rust_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON conversation_messages TO web_user;
GRANT USAGE, SELECT ON SEQUENCE conversation_messages_id_seq TO web_user;

-- Trading plans: structured plan entity per symbol (direction, entry, targets, invalidation, timing). content = display text for list view.
CREATE TABLE IF NOT EXISTS trading_plans (
    id          BIGSERIAL PRIMARY KEY,
    symbol      TEXT NOT NULL,
    user_id     TEXT NOT NULL DEFAULT 'default',
    direction   TEXT NOT NULL DEFAULT '',
    entry       TEXT NOT NULL DEFAULT '',
    targets     JSONB NOT NULL DEFAULT '[]',
    invalidation TEXT NOT NULL DEFAULT '',
    timing      TEXT NOT NULL DEFAULT '',
    content     TEXT NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE trading_plans OWNER TO rust_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON trading_plans TO web_user;
GRANT USAGE, SELECT ON SEQUENCE trading_plans_id_seq TO web_user;
-- Backfill new columns for existing DBs (no-op if already present).
ALTER TABLE trading_plans ADD COLUMN IF NOT EXISTS direction TEXT NOT NULL DEFAULT '';
ALTER TABLE trading_plans ADD COLUMN IF NOT EXISTS entry TEXT NOT NULL DEFAULT '';
ALTER TABLE trading_plans ADD COLUMN IF NOT EXISTS targets JSONB NOT NULL DEFAULT '[]';
ALTER TABLE trading_plans ADD COLUMN IF NOT EXISTS invalidation TEXT NOT NULL DEFAULT '';
ALTER TABLE trading_plans ADD COLUMN IF NOT EXISTS timing TEXT NOT NULL DEFAULT '';
ALTER TABLE trading_plans ADD COLUMN IF NOT EXISTS screenshot_json JSONB;

-- Recognized patterns: structured pattern entity per symbol. content = display text for list view.
CREATE TABLE IF NOT EXISTS recognized_patterns (
    id               BIGSERIAL PRIMARY KEY,
    symbol           TEXT NOT NULL,
    user_id          TEXT NOT NULL DEFAULT 'default',
    pattern_name     TEXT NOT NULL DEFAULT '',
    bias             TEXT NOT NULL DEFAULT '',
    patterns_json    JSONB NOT NULL DEFAULT '[]',
    screenshot_json  JSONB,
    content          TEXT NOT NULL DEFAULT '',
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE recognized_patterns OWNER TO rust_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON recognized_patterns TO web_user;
GRANT USAGE, SELECT ON SEQUENCE recognized_patterns_id_seq TO web_user;

-- Alert groups: user-defined buckets for bulk enable/disable (up to 5 per user).
CREATE TABLE IF NOT EXISTS alert_groups (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL DEFAULT 'default',
    name        TEXT NOT NULL,
    color_index INTEGER NOT NULL CHECK (color_index >= 0 AND color_index <= 4),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, name),
    UNIQUE (user_id, color_index)
);
ALTER TABLE alert_groups OWNER TO rust_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON alert_groups TO web_user;

-- Alert preferences: one row per user.
CREATE TABLE IF NOT EXISTS alert_preferences (
    user_id           TEXT PRIMARY KEY,
    global_mute       BOOLEAN NOT NULL DEFAULT false,
    global_volume     REAL NOT NULL DEFAULT 0.75,
    pause_when_hidden BOOLEAN NOT NULL DEFAULT false,
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE alert_preferences OWNER TO rust_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON alert_preferences TO web_user;

-- Alerts: candle-sound and condition alerts scoped per user.
CREATE TABLE IF NOT EXISTS alerts (
    id            TEXT PRIMARY KEY,
    user_id       TEXT NOT NULL DEFAULT 'default',
    group_id      TEXT REFERENCES alert_groups(id) ON DELETE SET NULL,
    kind          TEXT NOT NULL CHECK (kind IN ('candle_sound', 'condition')),
    name          TEXT NOT NULL,
    enabled       BOOLEAN NOT NULL DEFAULT true,
    symbol        TEXT NOT NULL,
    exchange_id   BIGINT NOT NULL,
    interval      TEXT NOT NULL,
    candle_source TEXT NOT NULL,
    market_type   TEXT NOT NULL DEFAULT 'spot',
    cooldown_ms   INTEGER NOT NULL DEFAULT 1000,
    config        JSONB NOT NULL DEFAULT '{}',
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_fired_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS alerts_user_enabled_idx
    ON alerts (user_id, enabled);
CREATE INDEX IF NOT EXISTS alerts_user_symbol_idx
    ON alerts (user_id, symbol, exchange_id, interval);
ALTER TABLE alerts OWNER TO rust_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON alerts TO web_user;

-- Alert firing history.
CREATE TABLE IF NOT EXISTS alert_firings (
    id        TEXT PRIMARY KEY,
    user_id   TEXT NOT NULL DEFAULT 'default',
    alert_id  TEXT NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
    fired_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    symbol    TEXT NOT NULL,
    summary   TEXT NOT NULL,
    payload   JSONB
);
CREATE INDEX IF NOT EXISTS alert_firings_user_fired_at_idx
    ON alert_firings (user_id, fired_at DESC);
ALTER TABLE alert_firings OWNER TO rust_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON alert_firings TO web_user;
