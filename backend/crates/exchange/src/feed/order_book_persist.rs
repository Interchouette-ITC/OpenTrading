// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Shared helpers to persist WebSocket depth snapshots into [`OrderBookState`].

use super::state::OrderBookState;
use super::utc_midnight;
use crate::common::order_book::{FEED_ORDERBOOK_MAX_DEPTH, from_sorted_sides};
use crate::instrument::InstrumentKey;

/// Parses `[[price, qty], ...]` rows from a JSON array, including zero-qty rows for delta deletes.
pub fn parse_json_string_pair_levels_with_zero(
    value: Option<&serde_json::Value>,
) -> Vec<(f64, f64)> {
    let Some(array) = value.and_then(|v| v.as_array()) else {
        return Vec::new();
    };
    array
        .iter()
        .filter_map(|row| {
            let pair = row.as_array()?;
            let price = pair.first()?.as_str()?.parse::<f64>().ok()?;
            let quantity = pair.get(1)?.as_str()?.parse::<f64>().ok()?;
            (price.is_finite() && quantity.is_finite() && quantity >= 0.0)
                .then_some((price, quantity))
        })
        .collect()
}

/// Applies incremental depth rows: `quantity == 0` removes the price level.
pub fn apply_level_deltas(side: &mut Vec<(f64, f64)>, levels: &[(f64, f64)], is_bid: bool) {
    for (price, quantity) in levels {
        if !price.is_finite() {
            continue;
        }
        if *quantity <= 0.0 || !quantity.is_finite() {
            side.retain(|(existing_price, _)| !prices_equal(*existing_price, *price));
        } else if let Some(existing) = side
            .iter_mut()
            .find(|(existing_price, _)| prices_equal(*existing_price, *price))
        {
            existing.1 = *quantity;
        } else {
            side.push((*price, *quantity));
        }
    }
    sort_book_side(side, is_bid);
}

fn prices_equal(left: f64, right: f64) -> bool {
    (left - right).abs() < f64::EPSILON
}

pub fn sort_book_side(side: &mut [(f64, f64)], is_bid: bool) {
    if is_bid {
        side.sort_by(|left, right| {
            right
                .0
                .partial_cmp(&left.0)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
    } else {
        side.sort_by(|left, right| {
            left.0
                .partial_cmp(&right.0)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
    }
}

/// Parses `[[price, qty], ...]` rows from a JSON array.
pub fn parse_json_string_pair_levels(value: Option<&serde_json::Value>) -> Vec<(f64, f64)> {
    let Some(array) = value.and_then(|v| v.as_array()) else {
        return Vec::new();
    };
    array
        .iter()
        .filter_map(|row| {
            let pair = row.as_array()?;
            let price = pair.first()?.as_str()?.parse::<f64>().ok()?;
            let quantity = pair.get(1)?.as_str()?.parse::<f64>().ok()?;
            (price.is_finite() && quantity.is_finite() && quantity > 0.0)
                .then_some((price, quantity))
        })
        .collect()
}

/// Parses `[[price, qty], ...]` string rows.
pub fn parse_string_pair_levels(rows: &[[String; 2]]) -> Vec<(f64, f64)> {
    rows.iter()
        .filter_map(|row| {
            let price = row.first()?.parse::<f64>().ok()?;
            let quantity = row.get(1)?.parse::<f64>().ok()?;
            (price.is_finite() && quantity.is_finite() && quantity > 0.0)
                .then_some((price, quantity))
        })
        .collect()
}

pub async fn persist_spot_order_book(
    order_book_state: &OrderBookState,
    symbol: &str,
    exchange_id: u64,
    bids: &[(f64, f64)],
    asks: &[(f64, f64)],
    updated_at_ms: Option<i64>,
) {
    let mut bids = bids.to_vec();
    let mut asks = asks.to_vec();
    sort_book_side(&mut bids, true);
    sort_book_side(&mut asks, false);
    let book = from_sorted_sides(
        &bids,
        &asks,
        FEED_ORDERBOOK_MAX_DEPTH,
        updated_at_ms.or_else(|| Some(utc_midnight::now_epoch_ms())),
    );
    order_book_state
        .set_for(InstrumentKey::spot(symbol, exchange_id), book)
        .await;
}

#[cfg(test)]
mod tests {
    use super::{apply_level_deltas, parse_string_pair_levels};

    #[test]
    fn parse_string_pair_levels_skips_invalid_rows() {
        let rows = [["100.0".to_string(), "1.5".to_string()]];
        assert_eq!(parse_string_pair_levels(&rows).len(), 1);
    }

    #[test]
    fn apply_level_deltas_updates_inserts_and_removes() {
        let mut bids = vec![(100.0, 1.0), (99.0, 2.0)];
        apply_level_deltas(&mut bids, &[(100.0, 3.0), (98.0, 1.0), (99.0, 0.0)], true);
        assert_eq!(bids, vec![(100.0, 3.0), (98.0, 1.0)]);
    }
}
