mod snippet;

use async_trait::async_trait;
use rusqlite::{params, Connection};
use serde_json::Value;
use std::collections::HashSet;
use std::time::Instant;

use crate::domain::traits::SearchRepository;
use crate::error::AppResult;
use crate::infra::db::pool::DbContext;

pub use snippet::{escape_sql_like, SearchHit};
use snippet::{diversify_across_books, RawParagraph};

pub struct SqliteSearchRepository {
    db: DbContext,
}

impl SqliteSearchRepository {
    pub fn new(db: DbContext) -> Self {
        Self { db }
    }
}

fn map_raw_paragraph(r: &rusqlite::Row) -> rusqlite::Result<RawParagraph> {
    Ok(RawParagraph {
        id: r.get(0)?,
        book_id: r.get(1)?,
        book_title: r.get(2)?,
        book_author: r.get(3)?,
        cover_color: r.get(4)?,
        chapter_index: r.get(5)?,
        chapter_title: r.get(6)?,
        paragraph_index: r.get(7)?,
        char_offset: r.get(8)?,
        content: r.get(9)?,
    })
}

fn query_fts_candidates(
    conn: &Connection,
    trigram_terms: &[&str],
    terms: &[String],
    lower_terms: &[String],
    target_book: Option<&str>,
    effective_limit: usize,
) -> Vec<RawParagraph> {
    let fts_expr = trigram_terms
        .iter()
        .map(|t| format!("\"{}\"", t.replace('"', "\"\"")))
        .collect::<Vec<_>>()
        .join(" AND ");

    let candidate_limit = if target_book.is_some() {
        effective_limit * 4
    } else {
        (effective_limit * 8).max(240)
    };

    let query_sql = match target_book {
        Some(_) => {
            "SELECT p.id, p.book_id, p.book_title, p.book_author, p.cover_color,
                    p.chapter_index, p.chapter_title, p.paragraph_index, p.char_offset, p.content
             FROM book_fts f
             JOIN book_paragraphs p ON p.id = f.paragraph_id
             WHERE f.book_fts MATCH ? AND f.book_id = ?
             ORDER BY p.chapter_index ASC, p.paragraph_index ASC
             LIMIT ?"
        }
        None => {
            "SELECT p.id, p.book_id, p.book_title, p.book_author, p.cover_color,
                    p.chapter_index, p.chapter_title, p.paragraph_index, p.char_offset, p.content
             FROM book_fts f
             JOIN book_paragraphs p ON p.id = f.paragraph_id
             WHERE f.book_fts MATCH ?
             LIMIT ?"
        }
    };

    let Ok(mut stmt) = conn.prepare(query_sql) else {
        return Vec::new();
    };

    let mut candidate_rows: Vec<RawParagraph> = match target_book {
        Some(bid) => stmt
            .query_map(params![fts_expr, bid, candidate_limit as i64], map_raw_paragraph)
            .map(|rows| rows.filter_map(|r| r.ok()).collect())
            .unwrap_or_default(),
        None => stmt
            .query_map(params![fts_expr, candidate_limit as i64], map_raw_paragraph)
            .map(|rows| rows.filter_map(|r| r.ok()).collect())
            .unwrap_or_default(),
    };

    if terms.len() > 1 {
        candidate_rows.retain(|r| {
            let hay = format!("{}\n{}\n{}", r.content, r.chapter_title, r.book_title).to_lowercase();
            lower_terms.iter().all(|lt| hay.contains(lt))
        });
    }

    candidate_rows
}

fn query_like_candidates(
    conn: &Connection,
    terms: &[String],
    target_book: Option<&str>,
    effective_limit: usize,
) -> rusqlite::Result<Vec<RawParagraph>> {
    let mut where_clauses = Vec::new();
    let mut params_vec: Vec<rusqlite::types::Value> = Vec::new();

    if let Some(bid) = target_book {
        where_clauses.push("p.book_id = ?");
        params_vec.push(bid.to_string().into());
    }

    for term in terms {
        let pat = format!("%{}%", escape_sql_like(term));
        where_clauses.push("(p.content LIKE ? ESCAPE '\\' OR p.chapter_title LIKE ? ESCAPE '\\')");
        params_vec.push(pat.clone().into());
        params_vec.push(pat.into());
    }

    let candidate_limit = if target_book.is_some() {
        effective_limit
    } else {
        (effective_limit * 2).clamp(20, 60)
    };
    params_vec.push((candidate_limit as i64).into());

    let order_clause = if target_book.is_some() {
        "ORDER BY p.chapter_index ASC, p.paragraph_index ASC"
    } else {
        ""
    };

    let sql = format!(
        "SELECT p.id, p.book_id, p.book_title, p.book_author, p.cover_color,
                p.chapter_index, p.chapter_title, p.paragraph_index, p.char_offset, p.content
         FROM book_paragraphs p
         WHERE {}
         {}
         LIMIT ?",
        where_clauses.join(" AND "),
        order_clause
    );

    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt
        .query_map(rusqlite::params_from_iter(params_vec.iter()), map_raw_paragraph)?
        .filter_map(|r| r.ok())
        .collect();
    Ok(rows)
}

fn query_highlight_hits(
    conn: &Connection,
    terms: &[String],
    target_book: Option<&str>,
) -> Vec<Value> {
    if terms.is_empty() {
        return Vec::new();
    }
    let mut hl_where = Vec::new();
    let mut hl_params: Vec<rusqlite::types::Value> = Vec::new();

    if let Some(bid) = target_book {
        hl_where.push("h.book_id = ?");
        hl_params.push(bid.to_string().into());
    }
    for term in terms {
        let pat = format!("%{}%", escape_sql_like(term));
        hl_where.push("(h.selected_text LIKE ? ESCAPE '\\' OR h.note LIKE ? ESCAPE '\\')");
        hl_params.push(pat.clone().into());
        hl_params.push(pat.into());
    }

    let hl_sql = format!(
        "SELECT h.id, h.book_id, h.chapter_index, h.chapter_title, h.selected_text,
                h.paragraph_index, h.start_offset, h.end_offset, h.cfi_range, h.style_type,
                h.color, h.note, h.created_at, h.updated_at, b.title, b.author, b.cover_color
         FROM highlights h
         LEFT JOIN books b ON b.id = h.book_id
         WHERE {}
         ORDER BY h.created_at DESC
         LIMIT 20",
        hl_where.join(" AND ")
    );

    let mut highlight_hits = Vec::new();
    if let Ok(mut hl_stmt) = conn.prepare(&hl_sql) {
        if let Ok(mut rows) = hl_stmt.query(rusqlite::params_from_iter(hl_params.iter())) {
            while let Ok(Some(r)) = rows.next() {
                if let (Ok(id), Ok(book_id), Ok(ch_idx), Ok(ch_title), Ok(sel_text), Ok(color)) = (
                    r.get::<_, String>(0),
                    r.get::<_, String>(1),
                    r.get::<_, i64>(2),
                    r.get::<_, String>(3),
                    r.get::<_, String>(4),
                    r.get::<_, String>(10),
                ) {
                    highlight_hits.push(serde_json::json!({
                        "id": id,
                        "book_id": book_id,
                        "chapter_index": ch_idx,
                        "chapter_title": ch_title,
                        "selected_text": sel_text,
                        "paragraph_index": r.get::<_, Option<i64>>(5).ok().flatten().unwrap_or(0),
                        "style_type": r.get::<_, Option<String>>(9).ok().flatten().unwrap_or_else(|| "marker".into()),
                        "color": color,
                        "note": r.get::<_, Option<String>>(11).ok().flatten(),
                        "book_title": r.get::<_, Option<String>>(14).ok().flatten().unwrap_or_default(),
                        "book_author": r.get::<_, Option<String>>(15).ok().flatten().unwrap_or_default(),
                        "cover_color": r.get::<_, Option<String>>(16).ok().flatten().unwrap_or_else(|| "#1e293b".into()),
                    }));
                }
            }
        }
    }
    highlight_hits
}

#[async_trait]
impl SearchRepository for SqliteSearchRepository {
    async fn search(&self, q: &str, book_id: Option<&str>, limit: usize) -> AppResult<Value> {
        let query_str = q.trim().to_string();
        let target_book = book_id.map(|s| s.to_string());
        let effective_limit = limit.clamp(1, 200);

        self.db
            .interact(move |conn| {
                let start = Instant::now();
                if query_str.is_empty() || (target_book.is_none() && query_str.chars().count() < 2) {
                    return Ok(serde_json::json!({
                        "query": query_str,
                        "elapsed_ms": 0.0,
                        "engine": "SQLite FTS5 Trigram Inverted Index",
                        "total_matches": 0,
                        "books_matched": 0,
                        "chapter_hits": [],
                        "highlight_hits": [],
                    }));
                }

                let terms: Vec<String> = query_str
                    .split_whitespace()
                    .filter(|s| !s.is_empty())
                    .map(|s| s.to_string())
                    .collect();
                let lower_q = query_str.to_lowercase();
                let lower_terms: Vec<String> = terms.iter().map(|t| t.to_lowercase()).collect();
                let trigram_terms: Vec<&str> = terms
                    .iter()
                    .map(|s| s.as_str())
                    .filter(|t| t.chars().count() >= 3)
                    .collect();

                let mut chapter_hits: Vec<SearchHit> = Vec::new();
                let mut used_fts = false;

                if !trigram_terms.is_empty() {
                    let filtered = query_fts_candidates(
                        conn,
                        &trigram_terms,
                        &terms,
                        &lower_terms,
                        target_book.as_deref(),
                        effective_limit,
                    );
                    if !filtered.is_empty() {
                        used_fts = true;
                        let selected = if target_book.is_none() {
                            diversify_across_books(filtered, effective_limit)
                        } else {
                            filtered.into_iter().take(effective_limit).collect()
                        };
                        chapter_hits = selected
                            .into_iter()
                            .map(|p| p.into_search_hit(&lower_q, &terms, &lower_terms))
                            .collect();
                    }
                }

                if chapter_hits.is_empty() && !terms.is_empty() {
                    let raw_rows = query_like_candidates(conn, &terms, target_book.as_deref(), effective_limit)?;
                    let selected = if target_book.is_none() {
                        diversify_across_books(raw_rows, effective_limit)
                    } else {
                        raw_rows.into_iter().take(effective_limit).collect()
                    };
                    chapter_hits = selected
                        .into_iter()
                        .map(|p| p.into_search_hit(&lower_q, &terms, &lower_terms))
                        .collect();
                }

                let highlight_hits = query_highlight_hits(conn, &terms, target_book.as_deref());

                let mut books_set: HashSet<String> = HashSet::new();
                let mut total_occurrences = 0;
                for h in &chapter_hits {
                    books_set.insert(h.book_id.clone());
                    total_occurrences += h.match_count;
                }
                for hh in &highlight_hits {
                    if let Some(bid) = hh.get("book_id").and_then(|v| v.as_str()) {
                        books_set.insert(bid.to_string());
                    }
                }

                let elapsed = (start.elapsed().as_secs_f64() * 1000.0 * 100.0).round() / 100.0;
                let engine = if used_fts || !trigram_terms.is_empty() {
                    "SQLite FTS5 Trigram Inverted Index"
                } else {
                    "SQLite Indexed Paragraph Scan"
                };

                Ok(serde_json::json!({
                    "query": query_str,
                    "elapsed_ms": elapsed,
                    "engine": engine,
                    "total_matches": total_occurrences + highlight_hits.len(),
                    "books_matched": books_set.len(),
                    "chapter_hits": chapter_hits,
                    "highlight_hits": highlight_hits,
                }))
            })
            .await
    }
}
