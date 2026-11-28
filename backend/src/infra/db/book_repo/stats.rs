use rusqlite::{params, OptionalExtension};
use std::collections::HashMap;

use crate::error::AppResult;
use crate::infra::db::pool::DbContext;

fn build_heatmap_and_streak(
    now: chrono::DateTime<chrono::Local>,
    session_map: &HashMap<String, (i64, i64)>,
) -> (Vec<serde_json::Value>, i32) {
    let mut heatmap = Vec::with_capacity(35);
    for i in (0..35).rev() {
        let day_str = (now - chrono::Duration::days(i)).format("%Y-%m-%d").to_string();
        let (secs, words) = session_map.get(&day_str).copied().unwrap_or((0, 0));
        let level = match secs {
            0 => 0,
            1..=1199 => 1,
            1200..=2399 => 2,
            2400..=3599 => 3,
            _ => 4,
        };
        heatmap.push(serde_json::json!({
            "date": day_str,
            "minutes": (secs as f64 / 60.0).round() as i64,
            "words": words,
            "level": level,
        }));
    }

    let mut streak_days = 0;
    for i in 0..=365 {
        let day_str = (now - chrono::Duration::days(i)).format("%Y-%m-%d").to_string();
        if session_map.get(&day_str).map(|&(s, _)| s > 0).unwrap_or(false) {
            streak_days += 1;
            continue;
        }
        if i != 0 {
            break;
        }
    }

    (heatmap, streak_days)
}

pub(super) async fn get_stats_overview(db: &DbContext) -> AppResult<serde_json::Value> {
    db.interact(|conn| {
        let (total_books, total_seconds, total_words, finished_count, reading_count): (i64, i64, i64, i64, i64) =
            conn.query_row(
                "SELECT COUNT(*),
                        COALESCE(SUM(total_reading_seconds), 0),
                        COALESCE(SUM(word_count), 0),
                        COALESCE(SUM(CASE WHEN status = 'finished' THEN 1 ELSE 0 END), 0),
                        COALESCE(SUM(CASE WHEN status = 'reading' THEN 1 ELSE 0 END), 0)
                 FROM books",
                [],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)),
            )
            .unwrap_or((0, 0, 0, 0, 0));

        let indexed_paragraphs: i64 = conn
            .query_row("SELECT COUNT(*) FROM book_paragraphs", [], |r| r.get(0))
            .unwrap_or(0);
        let hl_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM highlights", [], |r| r.get(0))
            .unwrap_or(0);
        let notes_count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM highlights WHERE note IS NOT NULL AND TRIM(note) != ''",
                [],
                |r| r.get(0),
            )
            .unwrap_or(0);

        let mut session_map: HashMap<String, (i64, i64)> = HashMap::new();
        if let Ok(mut stmt) = conn.prepare(
            "SELECT session_date, SUM(duration_seconds), SUM(words_read)
             FROM reading_sessions
             GROUP BY session_date
             ORDER BY session_date ASC",
        ) {
            if let Ok(mut rows) = stmt.query([]) {
                while let Ok(Some(row)) = rows.next() {
                    let d: String = row.get(0).unwrap_or_default();
                    let secs: i64 = row.get(1).unwrap_or(0);
                    let words: i64 = row.get(2).unwrap_or(0);
                    session_map.insert(d, (secs, words));
                }
            }
        }

        let now = chrono::Local::now();
        let today_str = now.format("%Y-%m-%d").to_string();
        let today_seconds = session_map.get(&today_str).copied().unwrap_or((0, 0)).0;
        let (heatmap, streak_days) = build_heatmap_and_streak(now, &session_map);

        let effective_total_seconds = total_seconds.max(today_seconds);
        let total_reading_hours = ((effective_total_seconds as f64 / 3600.0) * 10.0).round() / 10.0;

        Ok(serde_json::json!({
            "ok": true,
            "engine": "Rust Axum + SQLite WAL FTS5",
            "total_books": total_books,
            "books_count": total_books,
            "total_paragraphs": indexed_paragraphs,
            "indexed_paragraphs": indexed_paragraphs,
            "total_reading_seconds": effective_total_seconds,
            "total_reading_hours": total_reading_hours,
            "today_reading_seconds": today_seconds,
            "today_reading_minutes": (today_seconds as f64 / 60.0).round() as i64,
            "reading_books": reading_count,
            "finished_books": finished_count,
            "total_words_in_library": total_words,
            "highlights_count": hl_count,
            "notes_count": notes_count,
            "streak_days": streak_days,
            "heatmap": heatmap,
        }))
    })
    .await
}

pub(super) async fn record_session(
    db: &DbContext,
    book_id: &str,
    duration_seconds: i64,
) -> AppResult<serde_json::Value> {
    let bid = book_id.to_string();
    db.interact(move |conn| {
        let duration = duration_seconds.clamp(1, 120);
        let now = chrono::Local::now();
        let date_str = now.format("%Y-%m-%d").to_string();
        let now_iso = now.to_rfc3339();
        let pages = (duration as f64 / 120.0).round() as i64;
        let words = ((duration as f64 / 60.0) * 350.0).round() as i64;

        let existing: Option<String> = conn
            .query_row(
                "SELECT id FROM reading_sessions WHERE book_id = ? AND session_date = ? LIMIT 1",
                params![&bid, &date_str],
                |r| r.get(0),
            )
            .optional()?;

        let session_id = if let Some(sid) = existing {
            conn.execute(
                "UPDATE reading_sessions
                 SET duration_seconds = duration_seconds + ?,
                     pages_read = pages_read + ?,
                     words_read = words_read + ?
                 WHERE id = ?",
                params![duration, pages, words, &sid],
            )?;
            sid
        } else {
            let sid = format!(
                "sess_{}_{}_{}",
                date_str,
                now.timestamp_millis(),
                now.timestamp_subsec_micros()
            );
            conn.execute(
                "INSERT INTO reading_sessions (id, book_id, duration_seconds, pages_read, words_read, session_date, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?)",
                params![&sid, &bid, duration, pages, words, &date_str, &now_iso],
            )?;
            sid
        };

        conn.execute(
            "UPDATE books SET total_reading_seconds = total_reading_seconds + ?, last_read_at = ? WHERE id = ?",
            params![duration, &now_iso, &bid],
        )?;

        Ok(serde_json::json!({
            "ok": true,
            "session_id": session_id,
            "duration_seconds": duration,
        }))
    })
    .await
}
