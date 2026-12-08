use rusqlite::Connection;

pub(super) fn seed_defaults(conn: &Connection) -> rusqlite::Result<()> {
    let now = chrono::Utc::now().to_rfc3339();

    let has_libs: i64 = conn
        .query_row("SELECT EXISTS(SELECT 1 FROM reading_libraries LIMIT 1)", [], |r| r.get(0))
        .unwrap_or(0);
    if has_libs == 0 {
        let default_libs = [
            ("lib-default", "全部馆藏", "📚", "#2563eb", "系统默认全量书籍馆藏", 0),
            ("lib-tech", "技术架构与工程", "⚡", "#0f766e", "系统架构、编程语言与底层原理精选", 10),
            ("lib-literature", "经典文学与小说", "☕", "#7c2d12", "世界名著、科幻奇幻与现当代文学经典", 20),
            ("lib-history", "历史哲学与社科", "🏛️", "#4c1d95", "历史演进、哲学思辨与经济社科经典", 30),
        ];
        for (id, name, icon, color, desc, sort) in default_libs {
            let _ = conn.execute(
                "INSERT INTO reading_libraries (id, name, icon, color, description, sort_order, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?)",
                rusqlite::params![id, name, icon, color, desc, sort, &now],
            );
        }
    }

    let cfg = crate::config::current_config();
    let src_cnt: i64 = conn
        .query_row("SELECT COUNT(*) FROM book_sources", [], |r| r.get(0))
        .unwrap_or(0);
    if src_cnt < 7 {
        let default_sources = [
            ("zlib-official", "zlibrary", "Z-Library 全球数字图书馆 (Z-Lib 专属引擎)", "支持配置个人 Z-Library 专属域名、Remix 认证 Token 或镜像节点，检索全球馆藏。", cfg.endpoints.zlib_url.as_str(), 10),
            ("annas-archive", "annas_archive", "Anna's Archive 安娜的档案 (Z-Lib + LibGen 全量索引)", "全球最大开源影子图书馆聚合索引，支持标题、作者、ISBN 与 MD5 检索。", cfg.endpoints.annas_archive_url.as_str(), 20),
            ("gutenberg-direct", "gutenberg", "Project Gutenberg 全球公版书直连 (Gutendex 免配置)", "无需账号即可实时搜索并直接下载 70,000+ 本高质量 EPUB/TXT 公版图书。", cfg.endpoints.gutenberg_url.as_str(), 30),
            ("openlibrary-direct", "openlibrary", "OpenLibrary & Internet Archive 开放书库", "互联网档案馆开放图书检索引擎，支持数百万册全球出版物元数据与公版全文下载。", cfg.endpoints.openlibrary_url.as_str(), 40),
            ("standard-opds", "opds", "Standard Ebooks / 自定义 OPDS 书源通道", "兼容 Calibre-Web、Komga、Kavita 及 Standard Ebooks 等标准 OPDS 1.2 订阅源。", cfg.endpoints.standard_opds_url.as_str(), 50),
            ("archive-direct", "openlibrary", "Internet Archive 全球数字档案馆 (直连检索)", "直连 Archive.org 数字文献馆藏，支持多语种扫描本与 EPUB/PDF 全文获取。", cfg.endpoints.archive_org_url.as_str(), 60),
            ("calibre-opds", "opds", "Calibre-Web / 私有 OPDS 书库订阅", "支持接入自建 Calibre-Web、Komga 或局域网 OPDS 目录服务。", cfg.endpoints.calibre_opds_url.as_str(), 70),
        ];
        for (id, stype, name, desc, url, prio) in default_sources {
            let _ = conn.execute(
                "INSERT OR IGNORE INTO book_sources (id, source_type, name, description, base_url, mirror_urls, auth_config, proxy_url, enabled, priority, last_test_ms, last_test_status, updated_at)
                 VALUES (?, ?, ?, ?, ?, '[]', '{}', '', 1, ?, 0, 'ready', ?)",
                rusqlite::params![id, stype, name, desc, url, prio, &now],
            );
        }
    }

    cleanup_orphaned_pdf_cache(conn, &cfg.pdf_cache_dir);
    Ok(())
}

fn cleanup_orphaned_pdf_cache(conn: &Connection, pdf_cache_dir: &std::path::Path) {
    if let Ok(entries) = std::fs::read_dir(pdf_cache_dir) {
        let mut valid_ids = std::collections::HashSet::new();
        if let Ok(mut stmt) = conn.prepare("SELECT id FROM books") {
            if let Ok(rows) = stmt.query_map([], |r| r.get::<_, String>(0)) {
                for id in rows.flatten() {
                    valid_ids.insert(id);
                }
            }
        }
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() {
                if let Some(name) = p.file_name().and_then(|n| n.to_str()) {
                    if !valid_ids.contains(name) {
                        let _ = std::fs::remove_dir_all(&p);
                    }
                }
            }
        }
    }
}

pub(super) fn ensure_fts_populated(conn: &Connection) -> rusqlite::Result<()> {
    let fts_sql: String = conn
        .query_row(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name='book_fts'",
            [],
            |r| r.get(0),
        )
        .unwrap_or_default();

    let fts_lower = fts_sql.to_lowercase();
    let needs_recreate = !fts_lower.contains("trigram")
        || !fts_sql.contains("chapter_title")
        || fts_lower.contains("book_id unindexed");
    if needs_recreate {
        let _ = conn.execute_batch(
            "DROP TABLE IF EXISTS book_fts;
             CREATE VIRTUAL TABLE book_fts USING fts5(
               paragraph_id UNINDEXED,
               book_id,
               chapter_index UNINDEXED,
               paragraph_index UNINDEXED,
               book_title,
               chapter_title,
               content,
               tokenize = 'trigram'
             );",
        );
    }

    let has_paras: i64 = conn
        .query_row("SELECT EXISTS(SELECT 1 FROM book_paragraphs LIMIT 1)", [], |r| r.get(0))
        .unwrap_or(0);
    if has_paras == 0 {
        backfill_paragraphs_and_fts(conn)?;
    } else {
        let has_fts: i64 = conn
            .query_row("SELECT EXISTS(SELECT 1 FROM book_fts LIMIT 1)", [], |r| r.get(0))
            .unwrap_or(0);
        if has_fts == 0 {
            let _ = conn.execute(
                "INSERT INTO book_fts (paragraph_id, book_id, chapter_index, paragraph_index, book_title, chapter_title, content)
                 SELECT id, book_id, CAST(chapter_index AS TEXT), CAST(paragraph_index AS TEXT), book_title, chapter_title, content
                 FROM book_paragraphs",
                [],
            );
        }
    }

    let _ = conn.execute(
        "UPDATE books
         SET status = 'reading'
         WHERE status = 'finished'
           AND id IN (SELECT book_id FROM reading_progress WHERE percentage < 95.0)",
        [],
    );

    Ok(())
}

fn backfill_paragraphs_and_fts(conn: &Connection) -> rusqlite::Result<()> {
    let mut stmt = conn.prepare(
        "SELECT id, title, author, cover_color, chapters_json FROM books WHERE chapters_json != '[]'",
    )?;
    let books: Vec<(String, String, String, String, String)> = stmt
        .query_map([], |row| {
            Ok((
                row.get(0)?,
                row.get(1)?,
                row.get(2)?,
                row.get::<_, Option<String>>(3)?.unwrap_or_else(|| "#1e293b".to_string()),
                row.get(4)?,
            ))
        })?
        .filter_map(|r| r.ok())
        .collect();

    if books.is_empty() {
        return Ok(());
    }

    let tx = conn.unchecked_transaction()?;
    {
        let mut ins_para = tx.prepare(
            "INSERT INTO book_paragraphs (id, book_id, book_title, book_author, cover_color,
             chapter_index, chapter_title, paragraph_index, char_offset, content)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )?;
        let mut ins_fts = tx.prepare(
            "INSERT INTO book_fts (paragraph_id, book_id, chapter_index, paragraph_index,
             book_title, chapter_title, content)
             VALUES (?, ?, ?, ?, ?, ?, ?)",
        )?;
        for (id, title, author, cover_color, chapters_json) in books {
            if let Ok(chapters) = serde_json::from_str::<Vec<serde_json::Value>>(&chapters_json) {
                for (ch_idx, ch) in chapters.iter().enumerate() {
                    let ch_title = ch.get("title").and_then(|v| v.as_str()).unwrap_or("未命名章节");
                    let content = ch.get("content").and_then(|v| v.as_str()).unwrap_or("");
                    let mut running_offset: i64 = 0;
                    for (p_idx, para_text) in content.split('\n').map(str::trim).filter(|p| !p.is_empty()).enumerate() {
                        let para_id = format!("{}_c{}_p{}", id, ch_idx, p_idx);
                        let _ = ins_para.execute(rusqlite::params![
                            &para_id, &id, &title, &author, &cover_color,
                            ch_idx as i64, ch_title, p_idx as i64, running_offset, para_text
                        ]);
                        let _ = ins_fts.execute(rusqlite::params![
                            &para_id, &id, ch_idx.to_string(), p_idx.to_string(),
                            &title, ch_title, para_text
                        ]);
                        running_offset += (para_text.chars().count() as i64) + 2;
                    }
                }
            }
        }
    }
    tx.commit()?;
    Ok(())
}
