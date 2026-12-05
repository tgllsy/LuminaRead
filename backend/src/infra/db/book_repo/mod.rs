mod chapters;
mod index;
mod stats;

use async_trait::async_trait;
use rusqlite::{params, OptionalExtension};

use crate::domain::entities::book::{Book, BookFormat, BookStatus};
use crate::domain::traits::{BookFilter, BookRepository};
use crate::error::AppResult;
use crate::infra::db::pool::DbContext;

pub struct SqliteBookRepository {
    db: DbContext,
}

impl SqliteBookRepository {
    pub fn new(db: DbContext) -> Self {
        Self { db }
    }
}

const BOOK_SELECT_COLUMNS: &str = "
    b.id, b.title, b.author, b.cover_url, b.cover_color, b.isbn, b.publisher, b.publish_year,
    b.source_type, b.format, b.file_path, b.file_size, b.word_count, b.category, b.library_id,
    b.tags, b.status, b.import_progress, b.import_step, b.import_error, b.total_reading_seconds,
    b.last_read_at, b.description, b.created_at, COALESCE(b.chapters_count, 0),
    rp.chapter_index, rp.scroll_offset, rp.cfi, rp.percentage, rp.device_name, rp.updated_at";

fn map_book_row(r: &rusqlite::Row) -> rusqlite::Result<Book> {
    let id: String = r.get(0)?;
    let fmt_str: String = r.get(9)?;
    let status_str: String = r.get(16)?;
    let tags_str: String = r.get::<_, Option<String>>(15)?.unwrap_or_else(|| "[]".into());
    let tags = serde_json::from_str(&tags_str).unwrap_or_default();
    let created_at: String = r.get(23)?;
    let chapters_count = r.get::<_, Option<i64>>(24)?.unwrap_or(0).max(0) as usize;

    let rp_ch: Option<i64> = r.get(25).ok().flatten();
    let progress = rp_ch.map(|chapter_index| crate::domain::entities::reader::ReadingProgress {
        book_id: id.clone(),
        chapter_index,
        scroll_offset: r.get::<_, Option<f64>>(26).ok().flatten().unwrap_or(0.0),
        cfi: r.get::<_, Option<String>>(27).ok().flatten(),
        percentage: r.get::<_, Option<f64>>(28).ok().flatten().unwrap_or(0.0),
        device_name: r.get::<_, Option<String>>(29).ok().flatten(),
        updated_at: r
            .get::<_, Option<String>>(30)
            .ok()
            .flatten()
            .unwrap_or_else(|| created_at.clone()),
    });

    Ok(Book {
        id,
        title: r.get(1)?,
        author: r.get(2)?,
        cover_url: r.get::<_, Option<String>>(3)?.unwrap_or_default(),
        cover_color: r.get::<_, Option<String>>(4)?.unwrap_or_default(),
        isbn: r.get::<_, Option<String>>(5)?.unwrap_or_default(),
        publisher: r.get::<_, Option<String>>(6)?.unwrap_or_default(),
        publish_year: r.get::<_, Option<String>>(7)?.unwrap_or_default(),
        source_type: r.get(8)?,
        format: BookFormat::from_ext(&fmt_str).unwrap_or(BookFormat::Txt),
        file_path: r.get::<_, Option<String>>(10)?.unwrap_or_default(),
        file_size: r.get::<_, Option<i64>>(11)?.unwrap_or(0),
        word_count: r.get::<_, Option<i64>>(12)?.unwrap_or(0),
        category: r.get::<_, Option<String>>(13)?.unwrap_or_default(),
        library_id: r.get::<_, Option<String>>(14)?.unwrap_or_default(),
        tags,
        status: BookStatus::from_str(&status_str),
        import_progress: r.get::<_, Option<i64>>(17)?.unwrap_or(100),
        import_step: r.get::<_, Option<String>>(18)?.unwrap_or_default(),
        import_error: r.get::<_, Option<String>>(19)?.unwrap_or_default(),
        total_reading_seconds: r.get::<_, Option<i64>>(20)?.unwrap_or(0),
        last_read_at: r.get::<_, Option<String>>(21)?.unwrap_or_default(),
        description: r.get::<_, Option<String>>(22)?.unwrap_or_default(),
        chapters_count,
        created_at,
        progress,
    })
}

#[async_trait]
impl BookRepository for SqliteBookRepository {
    async fn find_by_id(&self, id: &str) -> AppResult<Option<Book>> {
        let id_owned = id.to_string();
        self.db
            .interact(move |conn| {
                let sql = format!(
                    "SELECT {} FROM books b LEFT JOIN reading_progress rp ON rp.book_id = b.id WHERE b.id = ?",
                    BOOK_SELECT_COLUMNS
                );
                let mut stmt = conn.prepare(&sql)?;
                let mut rows = stmt.query(params![id_owned])?;
                if let Some(r) = rows.next()? {
                    Ok(Some(map_book_row(r)?))
                } else {
                    Ok(None)
                }
            })
            .await
    }

    async fn list(&self, filter: &BookFilter) -> AppResult<Vec<Book>> {
        let lib_id = filter.library_id.clone();
        let status = filter.status.clone();
        self.db
            .interact(move |conn| {
                let mut conditions = Vec::new();
                let mut params_vec: Vec<rusqlite::types::Value> = Vec::new();

                if let Some(id) = &lib_id {
                    if id != "all" && !id.is_empty() {
                        conditions.push("b.library_id = ?");
                        params_vec.push(id.clone().into());
                    }
                }
                if let Some(st) = &status {
                    if !st.is_empty() {
                        conditions.push("b.status = ?");
                        params_vec.push(st.clone().into());
                    }
                }

                let where_clause = if conditions.is_empty() {
                    String::new()
                } else {
                    format!("WHERE {}", conditions.join(" AND "))
                };

                let sql = format!(
                    "SELECT {}
                     FROM books b
                     LEFT JOIN reading_progress rp ON rp.book_id = b.id
                     {}
                     ORDER BY
                        CASE
                            WHEN (b.last_read_at IS NOT NULL AND b.last_read_at != '') OR rp.updated_at IS NOT NULL THEN 0
                            ELSE 1
                        END ASC,
                        COALESCE(NULLIF(b.last_read_at, ''), rp.updated_at, '') DESC,
                        b.created_at DESC",
                    BOOK_SELECT_COLUMNS, where_clause
                );

                let mut stmt = conn.prepare(&sql)?;
                let params_slice: Vec<&dyn rusqlite::ToSql> =
                    params_vec.iter().map(|v| v as &dyn rusqlite::ToSql).collect();
                let books = stmt
                    .query_map(params_slice.as_slice(), map_book_row)?
                    .filter_map(|r| r.ok())
                    .collect();
                Ok(books)
            })
            .await
    }

    async fn save(&self, book: &Book, chapters_raw_json: &str) -> AppResult<()> {
        let b = book.clone();
        let chapters = chapters_raw_json.to_string();
        self.db
            .interact(move |conn| {
                let tags_str = serde_json::to_string(&b.tags).unwrap_or_else(|_| "[]".into());
                let tx = conn.transaction()?;
                tx.execute(
                    "INSERT INTO books (
                        id, title, author, cover_url, cover_color, isbn, publisher, publish_year,
                        source_type, format, file_path, file_size, word_count, category, library_id, tags,
                        status, import_progress, import_step, import_error, total_reading_seconds, last_read_at,
                        description, chapters_json, chapters_count, created_at
                     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                     ON CONFLICT(id) DO UPDATE SET
                        title = excluded.title,
                        author = excluded.author,
                        cover_url = excluded.cover_url,
                        cover_color = excluded.cover_color,
                        isbn = excluded.isbn,
                        publisher = excluded.publisher,
                        publish_year = excluded.publish_year,
                        source_type = excluded.source_type,
                        format = excluded.format,
                        file_path = excluded.file_path,
                        file_size = excluded.file_size,
                        word_count = excluded.word_count,
                        category = excluded.category,
                        library_id = excluded.library_id,
                        tags = excluded.tags,
                        status = excluded.status,
                        import_progress = excluded.import_progress,
                        import_step = excluded.import_step,
                        import_error = excluded.import_error,
                        total_reading_seconds = excluded.total_reading_seconds,
                        last_read_at = excluded.last_read_at,
                        description = excluded.description,
                        chapters_json = excluded.chapters_json,
                        chapters_count = excluded.chapters_count",
                    params![
                        &b.id, &b.title, &b.author, &b.cover_url, &b.cover_color,
                        &b.isbn, &b.publisher, &b.publish_year, &b.source_type,
                        b.format.as_str(), &b.file_path, b.file_size, b.word_count,
                        &b.category, &b.library_id, &tags_str, b.status.as_str(),
                        b.import_progress, &b.import_step, &b.import_error,
                        b.total_reading_seconds, &b.last_read_at, &b.description,
                        &chapters, b.chapters_count as i64, &b.created_at,
                    ],
                )?;
                chapters::sync_book_chapters_tx(&tx, &b.id, &chapters)?;
                tx.commit()?;
                Ok(())
            })
            .await
    }

    async fn update_meta(&self, book: &Book) -> AppResult<()> {
        let b = book.clone();
        self.db
            .interact(move |conn| {
                let tags_str = serde_json::to_string(&b.tags).unwrap_or_else(|_| "[]".into());
                let tx = conn.transaction()?;

                let existing_title_author: Option<(String, String)> = tx
                    .query_row(
                        "SELECT title, author FROM books WHERE id = ?",
                        params![&b.id],
                        |r| Ok((r.get(0)?, r.get(1)?)),
                    )
                    .optional()?;

                tx.execute(
                    "UPDATE books SET title = ?, author = ?, category = ?, library_id = ?, description = ?, tags = ?, status = ?, last_read_at = ?, total_reading_seconds = ? WHERE id = ?",
                    params![&b.title, &b.author, &b.category, &b.library_id, &b.description, &tags_str, b.status.as_str(), &b.last_read_at, b.total_reading_seconds, &b.id],
                )?;

                let title_or_author_changed = existing_title_author
                    .map(|(old_t, old_a)| old_t != b.title || old_a != b.author)
                    .unwrap_or(true);

                if title_or_author_changed {
                    tx.execute(
                        "UPDATE book_paragraphs SET book_title = ?, book_author = ? WHERE book_id = ?",
                        params![&b.title, &b.author, &b.id],
                    )?;
                    tx.execute(
                        "UPDATE book_fts SET book_title = ? WHERE book_id = ?",
                        params![&b.title, &b.id],
                    )?;
                    let _ = tx.execute(
                        "UPDATE ai_conversations SET book_title = ?, book_author = ? WHERE book_id = ?",
                        params![&b.title, &b.author, &b.id],
                    );
                }

                tx.commit()?;
                Ok(())
            })
            .await
    }

    async fn update_reading_state(
        &self,
        id: &str,
        status: &str,
        last_read_at: &str,
        total_reading_seconds: i64,
    ) -> AppResult<()> {
        let bid = id.to_string();
        let st = status.to_string();
        let lr = last_read_at.to_string();
        self.db
            .interact(move |conn| {
                conn.execute(
                    "UPDATE books SET status = ?, last_read_at = ?, total_reading_seconds = ? WHERE id = ?",
                    params![&st, &lr, total_reading_seconds, &bid],
                )?;
                Ok(())
            })
            .await
    }

    async fn update_import_status(
        &self,
        id: &str,
        progress: i64,
        step: &str,
        status: &str,
        error: &str,
    ) -> AppResult<()> {
        let bid = id.to_string();
        let s = step.to_string();
        let st = status.to_string();
        let err = error.to_string();
        self.db
            .interact(move |conn| {
                conn.execute(
                    "UPDATE books SET import_progress = ?, import_step = ?, status = ?, import_error = ? WHERE id = ?",
                    params![progress, &s, &st, &err, &bid],
                )?;
                Ok(())
            })
            .await
    }

    async fn delete(&self, id: &str) -> AppResult<()> {
        let id_owned = id.to_string();
        self.db
            .interact(move |conn| {
                let tx = conn.transaction()?;
                tx.execute("DELETE FROM books WHERE id = ?", params![&id_owned])?;
                tx.execute("DELETE FROM reading_progress WHERE book_id = ?", params![&id_owned])?;
                tx.execute("DELETE FROM highlights WHERE book_id = ?", params![&id_owned])?;
                tx.execute("DELETE FROM bookmarks WHERE book_id = ?", params![&id_owned])?;
                tx.execute("DELETE FROM book_chapters WHERE book_id = ?", params![&id_owned])?;
                tx.execute("DELETE FROM book_paragraphs WHERE book_id = ?", params![&id_owned])?;
                tx.execute("DELETE FROM book_fts WHERE book_id = ?", params![&id_owned])?;
                let _ = tx.execute("DELETE FROM reading_sessions WHERE book_id = ?", params![&id_owned]);
                let _ = tx.execute("DELETE FROM download_tasks WHERE book_id = ?", params![&id_owned]);
                let _ = tx.execute("DELETE FROM ai_conversations WHERE book_id = ?", params![&id_owned]);
                let _ = tx.execute("DELETE FROM ai_copilot_cache WHERE book_id = ?", params![&id_owned]);
                tx.commit()?;
                Ok(())
            })
            .await
    }

    async fn get_raw_chapters(&self, id: &str) -> AppResult<Option<String>> {
        let bid = id.to_string();
        self.db
            .interact(move |conn| {
                let res: rusqlite::Result<String> = conn.query_row(
                    "SELECT chapters_json FROM books WHERE id = ?",
                    params![&bid],
                    |r| r.get(0),
                );
                Ok(res.ok())
            })
            .await
    }

    async fn get_chapter_toc(&self, id: &str) -> AppResult<Vec<serde_json::Value>> {
        let bid = id.to_string();
        self.db.interact(move |conn| chapters::query_chapter_toc(conn, &bid)).await
    }

    async fn get_chapter_by_index(&self, id: &str, index: usize) -> AppResult<Option<serde_json::Value>> {
        let bid = id.to_string();
        self.db.interact(move |conn| chapters::query_chapter_by_index(conn, &bid, index)).await
    }

    async fn get_chapters_window(&self, id: &str, start: usize, end: usize) -> AppResult<Vec<(usize, serde_json::Value)>> {
        let bid = id.to_string();
        self.db.interact(move |conn| chapters::query_chapters_window(conn, &bid, start, end)).await
    }

    async fn get_character_graph(&self, id: &str) -> AppResult<Option<String>> {
        let bid = id.to_string();
        self.db
            .interact(move |conn| {
                let res: rusqlite::Result<String> = conn.query_row(
                    "SELECT character_graph_json FROM books WHERE id = ?",
                    params![&bid],
                    |r| r.get(0),
                );
                Ok(res.ok())
            })
            .await
    }

    async fn batch_index_paragraphs(
        &self,
        book_id: &str,
        title: &str,
        author: &str,
        cover_color: &str,
        paragraphs: &[(usize, usize, i64, String, String)],
    ) -> AppResult<()> {
        index::batch_index_paragraphs(&self.db, book_id, title, author, cover_color, paragraphs).await
    }

    async fn count_all(&self) -> AppResult<(i64, i64)> {
        self.db
            .interact(|conn| {
                let books: i64 = conn.query_row("SELECT COUNT(*) FROM books", [], |r| r.get(0)).unwrap_or(0);
                let paras: i64 = conn.query_row("SELECT COUNT(*) FROM book_paragraphs", [], |r| r.get(0)).unwrap_or(0);
                Ok((books, paras))
            })
            .await
    }

    async fn get_stats_overview(&self) -> AppResult<serde_json::Value> {
        stats::get_stats_overview(&self.db).await
    }

    async fn record_session(&self, book_id: &str, duration_seconds: i64) -> AppResult<serde_json::Value> {
        stats::record_session(&self.db, book_id, duration_seconds).await
    }
}

