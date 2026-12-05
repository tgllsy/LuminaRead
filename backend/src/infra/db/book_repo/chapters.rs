use rusqlite::{params, Connection, OptionalExtension};
use serde_json::Value;

pub fn map_chapter_row(r: &rusqlite::Row) -> rusqlite::Result<Value> {
    let idx: i64 = r.get(0)?;
    let ch_id: String = r.get(1)?;
    let title: String = r.get(2)?;
    let content: String = r.get(3)?;
    let wc: i64 = r.get(4)?;
    let level: i64 = r.get(5)?;
    Ok(serde_json::json!({
        "id": ch_id,
        "title": title,
        "content": content,
        "wordCount": wc,
        "order": idx,
        "level": level,
    }))
}

pub fn sync_book_chapters_tx(
    conn: &Connection,
    book_id: &str,
    chapters_raw_json: &str,
) -> rusqlite::Result<()> {
    conn.execute("DELETE FROM book_chapters WHERE book_id = ?", params![book_id])?;
    let parsed: Vec<Value> = serde_json::from_str(chapters_raw_json).unwrap_or_default();
    if parsed.is_empty() {
        return Ok(());
    }
    let mut stmt = conn.prepare(
        "INSERT OR REPLACE INTO book_chapters (book_id, chapter_index, chapter_id, title, content, word_count, level)
         VALUES (?, ?, ?, ?, ?, ?, ?)",
    )?;
    for (idx, ch) in parsed.iter().enumerate() {
        let ch_id = ch
            .get("id")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .unwrap_or_else(|| format!("ch_{}", idx + 1));
        let title = ch.get("title").and_then(|v| v.as_str()).unwrap_or("");
        let content = ch.get("content").and_then(|v| v.as_str()).unwrap_or("");
        let wc = ch
            .get("wordCount")
            .and_then(|v| v.as_i64())
            .unwrap_or_else(|| content.chars().count() as i64);
        let level = ch.get("level").and_then(|v| v.as_i64()).unwrap_or(0);
        stmt.execute(params![book_id, idx as i64, ch_id, title, content, wc, level])?;
    }
    Ok(())
}

pub fn ensure_chapters_migrated(conn: &Connection, book_id: &str) -> rusqlite::Result<()> {
    let count: i64 = conn
        .query_row(
            "SELECT COUNT(1) FROM book_chapters WHERE book_id = ?",
            params![book_id],
            |r| r.get(0),
        )
        .unwrap_or(0);
    if count > 0 {
        return Ok(());
    }
    if let Some(raw) = conn
        .query_row(
            "SELECT chapters_json FROM books WHERE id = ?",
            params![book_id],
            |r| r.get::<_, String>(0),
        )
        .optional()?
    {
        if raw.len() > 2 {
            sync_book_chapters_tx(conn, book_id, &raw)?;
        }
    }
    Ok(())
}

pub fn query_chapter_toc(conn: &Connection, book_id: &str) -> rusqlite::Result<Vec<Value>> {
    ensure_chapters_migrated(conn, book_id)?;
    let mut stmt = conn.prepare(
        "SELECT chapter_index, chapter_id, title, word_count, level
         FROM book_chapters WHERE book_id = ? ORDER BY chapter_index ASC",
    )?;
    let rows = stmt
        .query_map(params![book_id], |r| {
            Ok(serde_json::json!({
                "id": r.get::<_, String>(1)?,
                "index": r.get::<_, i64>(0)?,
                "title": r.get::<_, String>(2)?,
                "wordCount": r.get::<_, i64>(3)?,
                "level": r.get::<_, i64>(4)?,
            }))
        })?
        .filter_map(|r| r.ok())
        .collect();
    Ok(rows)
}

pub fn query_chapter_by_index(
    conn: &Connection,
    book_id: &str,
    index: usize,
) -> rusqlite::Result<Option<Value>> {
    ensure_chapters_migrated(conn, book_id)?;
    conn.query_row(
        "SELECT chapter_index, chapter_id, title, content, word_count, level
         FROM book_chapters WHERE book_id = ? AND chapter_index = ?",
        params![book_id, index as i64],
        map_chapter_row,
    )
    .optional()
}

pub fn query_chapters_window(
    conn: &Connection,
    book_id: &str,
    start: usize,
    end: usize,
) -> rusqlite::Result<Vec<(usize, Value)>> {
    ensure_chapters_migrated(conn, book_id)?;
    let mut stmt = conn.prepare(
        "SELECT chapter_index, chapter_id, title, content, word_count, level
         FROM book_chapters
         WHERE book_id = ? AND chapter_index >= ? AND chapter_index <= ?
         ORDER BY chapter_index ASC",
    )?;
    let rows = stmt
        .query_map(params![book_id, start as i64, end as i64], |r| {
            let idx = r.get::<_, i64>(0)?.max(0) as usize;
            Ok((idx, map_chapter_row(r)?))
        })?
        .filter_map(|r| r.ok())
        .collect();
    Ok(rows)
}
