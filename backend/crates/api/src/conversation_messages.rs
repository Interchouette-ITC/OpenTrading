// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Read `conversation_messages` for LLM conversation mode (windowed history).

use sea_orm::sea_query::Value;
use sea_orm::{ConnectionTrait, DatabaseBackend, DbErr, Statement};

const DEFAULT_WINDOW: u32 = 50;

/// Returns the max number of messages to load for a conversation (env `LLM_CONVERSATION_WINDOW` or default).
#[must_use]
pub fn conversation_window() -> u32 {
    std::env::var("LLM_CONVERSATION_WINDOW")
        .ok()
        .and_then(|s| s.trim().parse().ok())
        .unwrap_or(DEFAULT_WINDOW)
}

/// One message row (role + content) from the DB.
#[derive(Debug)]
pub struct ConversationMessageRow {
    pub role: String,
    pub content: String,
}

/// Loads the last N messages for a conversation, verifying it belongs to `user_id`. Returns chronological order.
///
/// # Errors
/// Returns `DbErr` on query failure. Returns empty vec if conversation not found or not owned by user.
pub async fn fetch_window<C>(
    db: &C,
    conversation_id: i64,
    user_id: &str,
    limit: u32,
) -> Result<Vec<ConversationMessageRow>, DbErr>
where
    C: ConnectionTrait,
{
    let stmt = Statement::from_sql_and_values(
        DatabaseBackend::Postgres,
        r"
        SELECT t.role, t.content FROM (
            SELECT cm.role, cm.content, cm.created_at
            FROM conversation_messages cm
            WHERE cm.conversation_id = $1
            AND EXISTS (SELECT 1 FROM conversations c WHERE c.id = $1 AND c.user_id = $2)
            ORDER BY cm.created_at DESC
            LIMIT $3
        ) AS t
        ORDER BY t.created_at ASC
        ",
        [
            Value::BigInt(Some(conversation_id)),
            Value::String(Some(user_id.to_string())),
            Value::Int(Some(
                limit.min(i32::MAX as u32).try_into().unwrap_or(i32::MAX),
            )),
        ],
    );
    let rows = db.query_all_raw(stmt).await?;
    let mut out = Vec::with_capacity(rows.len());
    for row in rows {
        let role: String = row.try_get("", "role")?;
        let content: String = row.try_get("", "content")?;
        out.push(ConversationMessageRow { role, content });
    }
    Ok(out)
}
