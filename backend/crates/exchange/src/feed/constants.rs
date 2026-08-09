// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Shared constants for WebSocket feeds.

/// Backoff steps in seconds between reconnect attempts; cap at 30s.
pub const RECONNECT_BACKOFF: [u64; 4] = [1, 2, 5, 30];
