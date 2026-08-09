// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Small helpers used by API handlers.

/// Keeps the last `limit` items; returns `vec` unchanged if `vec.len() <= limit`.
#[must_use]
pub fn trim_to_last<T>(vec: Vec<T>, limit: usize) -> Vec<T> {
    if vec.len() <= limit {
        vec
    } else {
        let start = vec.len() - limit;
        vec.into_iter().skip(start).take(limit).collect()
    }
}
