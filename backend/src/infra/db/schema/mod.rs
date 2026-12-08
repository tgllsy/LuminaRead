mod seed;

use rusqlite::Connection;

pub fn init_schema(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS reading_libraries (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          icon TEXT NOT NULL DEFAULT '📚',
          color TEXT NOT NULL DEFAULT '#2563eb',
          description TEXT DEFAULT '',
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS books (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          author TEXT NOT NULL DEFAULT '未知作者',
          cover_url TEXT DEFAULT '',
          cover_color TEXT DEFAULT '#1e293b',
          isbn TEXT DEFAULT '',
          publisher TEXT DEFAULT '',
          publish_year TEXT DEFAULT '',
          source_type TEXT NOT NULL DEFAULT 'local',
          format TEXT NOT NULL DEFAULT 'epub',
          file_path TEXT DEFAULT '',
          file_size INTEGER DEFAULT 0,
          word_count INTEGER DEFAULT 0,
          category TEXT DEFAULT '精选馆藏',
          library_id TEXT DEFAULT '',
          tags TEXT DEFAULT '[]',
          status TEXT NOT NULL DEFAULT 'unread',
          import_progress INTEGER DEFAULT 100,
          import_step TEXT DEFAULT '',
          import_error TEXT DEFAULT '',
          total_reading_seconds INTEGER DEFAULT 0,
          last_read_at TEXT DEFAULT '',
          description TEXT DEFAULT '',
          chapters_json TEXT NOT NULL DEFAULT '[]',
          character_graph_json TEXT DEFAULT '[]',
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS book_chapters (
          book_id TEXT NOT NULL,
          chapter_index INTEGER NOT NULL,
          chapter_id TEXT NOT NULL,
          title TEXT NOT NULL,
          content TEXT NOT NULL,
          word_count INTEGER NOT NULL DEFAULT 0,
          level INTEGER NOT NULL DEFAULT 0,
          PRIMARY KEY (book_id, chapter_index)
        );

        CREATE TABLE IF NOT EXISTS book_paragraphs (
          id TEXT PRIMARY KEY,
          book_id TEXT NOT NULL,
          book_title TEXT NOT NULL,
          book_author TEXT NOT NULL,
          cover_color TEXT NOT NULL DEFAULT '#1e293b',
          chapter_index INTEGER NOT NULL,
          chapter_title TEXT NOT NULL,
          paragraph_index INTEGER NOT NULL,
          char_offset INTEGER NOT NULL DEFAULT 0,
          content TEXT NOT NULL
        );

        CREATE VIRTUAL TABLE IF NOT EXISTS book_fts USING fts5(
          paragraph_id UNINDEXED,
          book_id,
          chapter_index UNINDEXED,
          paragraph_index UNINDEXED,
          book_title,
          chapter_title,
          content,
          tokenize = 'trigram'
        );

        CREATE TABLE IF NOT EXISTS reading_progress (
          book_id TEXT PRIMARY KEY,
          chapter_index INTEGER NOT NULL DEFAULT 0,
          scroll_offset REAL NOT NULL DEFAULT 0,
          cfi TEXT DEFAULT '',
          percentage REAL NOT NULL DEFAULT 0,
          device_name TEXT DEFAULT '',
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS highlights (
          id TEXT PRIMARY KEY,
          book_id TEXT NOT NULL,
          chapter_index INTEGER NOT NULL,
          chapter_title TEXT NOT NULL DEFAULT '',
          selected_text TEXT NOT NULL,
          paragraph_index INTEGER NOT NULL DEFAULT 0,
          start_offset INTEGER NOT NULL DEFAULT 0,
          end_offset INTEGER NOT NULL DEFAULT 0,
          cfi_range TEXT DEFAULT '',
          style_type TEXT NOT NULL DEFAULT 'highlight',
          color TEXT NOT NULL DEFAULT 'yellow',
          note TEXT DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS bookmarks (
          id TEXT PRIMARY KEY,
          book_id TEXT NOT NULL,
          chapter_index INTEGER NOT NULL,
          chapter_title TEXT NOT NULL DEFAULT '',
          snippet TEXT DEFAULT '',
          percentage REAL NOT NULL DEFAULT 0,
          scroll_offset REAL NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS book_sources (
          id TEXT PRIMARY KEY,
          source_type TEXT NOT NULL DEFAULT 'opds',
          name TEXT NOT NULL,
          description TEXT DEFAULT '',
          base_url TEXT NOT NULL,
          mirror_urls TEXT DEFAULT '[]',
          auth_config TEXT DEFAULT '{}',
          proxy_url TEXT DEFAULT '',
          enabled INTEGER NOT NULL DEFAULT 1,
          priority INTEGER NOT NULL DEFAULT 10,
          last_test_ms INTEGER NOT NULL DEFAULT 0,
          last_test_status TEXT DEFAULT 'ready',
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS download_tasks (
          id TEXT PRIMARY KEY,
          source_id TEXT NOT NULL,
          source_type TEXT NOT NULL DEFAULT 'opds',
          remote_id TEXT DEFAULT '',
          title TEXT NOT NULL,
          author TEXT DEFAULT '',
          format TEXT DEFAULT 'epub',
          file_size TEXT DEFAULT '',
          cover_url TEXT DEFAULT '',
          cover_color TEXT DEFAULT '#1e293b',
          download_url TEXT DEFAULT '',
          status TEXT NOT NULL DEFAULT 'pending',
          progress INTEGER NOT NULL DEFAULT 0,
          error_message TEXT DEFAULT '',
          book_id TEXT DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS ai_conversations (
          id TEXT PRIMARY KEY,
          book_id TEXT DEFAULT '',
          book_title TEXT NOT NULL DEFAULT '',
          book_author TEXT DEFAULT '',
          cover_color TEXT DEFAULT '#1e293b',
          chapter_index INTEGER NOT NULL DEFAULT 0,
          chapter_title TEXT DEFAULT '',
          paragraph_index INTEGER NOT NULL DEFAULT 0,
          selected_text TEXT DEFAULT '',
          mode TEXT NOT NULL DEFAULT 'explain',
          question TEXT NOT NULL,
          answer_title TEXT NOT NULL,
          answer_content TEXT NOT NULL,
          engine TEXT DEFAULT 'Built-in Lumina AI',
          follow_ups_json TEXT DEFAULT '[]',
          is_pinned INTEGER NOT NULL DEFAULT 0,
          saved_highlight_id TEXT DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS translation_cache (
          source_hash TEXT PRIMARY KEY,
          source_text TEXT NOT NULL,
          target_lang TEXT NOT NULL,
          translated_text TEXT NOT NULL,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS ai_copilot_cache (
          cache_key TEXT PRIMARY KEY,
          mode TEXT NOT NULL,
          response_json TEXT NOT NULL,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS tts_providers_config (
          id TEXT PRIMARY KEY,
          config_json TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS tts_audio_cache (
          cache_key TEXT PRIMARY KEY,
          voice TEXT NOT NULL,
          rate TEXT NOT NULL DEFAULT '+0%',
          pitch TEXT NOT NULL DEFAULT '+0Hz',
          text_hash TEXT NOT NULL,
          text_preview TEXT DEFAULT '',
          file_path TEXT NOT NULL,
          file_size INTEGER NOT NULL DEFAULT 0,
          duration_ms INTEGER NOT NULL DEFAULT 0,
          engine TEXT NOT NULL DEFAULT 'edge-neural',
          hit_count INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          last_accessed_at TEXT NOT NULL DEFAULT ''
        );

        CREATE INDEX IF NOT EXISTS idx_tts_last_accessed
          ON tts_audio_cache(last_accessed_at ASC);

        CREATE TABLE IF NOT EXISTS reading_sessions (
          id TEXT PRIMARY KEY,
          book_id TEXT NOT NULL,
          duration_seconds INTEGER NOT NULL,
          pages_read INTEGER NOT NULL DEFAULT 0,
          start_time TEXT NOT NULL DEFAULT '',
          end_time TEXT NOT NULL DEFAULT ''
        );

        CREATE INDEX IF NOT EXISTS idx_books_created_at ON books(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_books_library_id ON books(library_id);
        CREATE INDEX IF NOT EXISTS idx_highlights_book ON highlights(book_id);
        CREATE INDEX IF NOT EXISTS idx_bookmarks_book ON bookmarks(book_id);
        CREATE INDEX IF NOT EXISTS idx_paragraphs_book ON book_paragraphs(book_id);
        CREATE INDEX IF NOT EXISTS idx_paragraphs_book_ch ON book_paragraphs(book_id, chapter_index, paragraph_index);
        ",
    )?;

    apply_incremental_migrations(conn);
    seed::seed_defaults(conn)?;
    seed::ensure_fts_populated(conn)?;

    Ok(())
}

const SCHEMA_VERSION: i64 = 2;

fn apply_incremental_migrations(conn: &Connection) {
    let cur_ver: i64 = conn
        .query_row("PRAGMA user_version", [], |r| r.get(0))
        .unwrap_or(0);

    if cur_ver < SCHEMA_VERSION {
        let _ = conn.execute("ALTER TABLE books ADD COLUMN library_id TEXT DEFAULT ''", []);
        let _ = conn.execute("ALTER TABLE books ADD COLUMN import_progress INTEGER DEFAULT 100", []);
        let _ = conn.execute("ALTER TABLE books ADD COLUMN import_step TEXT DEFAULT ''", []);
        let _ = conn.execute("ALTER TABLE books ADD COLUMN import_error TEXT DEFAULT ''", []);
        let _ = conn.execute("ALTER TABLE books ADD COLUMN chapters_count INTEGER DEFAULT 0", []);
        let _ = conn.execute(
            "UPDATE books SET chapters_count = COALESCE(json_array_length(chapters_json), 0)
             WHERE (chapters_count IS NULL OR chapters_count = 0) AND chapters_json != '[]'",
            [],
        );
        let _ = conn.execute("ALTER TABLE reading_sessions ADD COLUMN session_date TEXT DEFAULT ''", []);
        let _ = conn.execute("ALTER TABLE reading_sessions ADD COLUMN words_read INTEGER DEFAULT 0", []);
        let _ = conn.execute("ALTER TABLE reading_sessions ADD COLUMN created_at TEXT DEFAULT ''", []);

        let _ = conn.execute_batch(
            "CREATE INDEX IF NOT EXISTS idx_books_status ON books(status);
             CREATE INDEX IF NOT EXISTS idx_sessions_book_date ON reading_sessions(book_id, session_date);
             CREATE INDEX IF NOT EXISTS idx_sessions_date ON reading_sessions(session_date);
             CREATE INDEX IF NOT EXISTS idx_highlights_created ON highlights(created_at DESC);
             CREATE INDEX IF NOT EXISTS idx_highlights_book_ch ON highlights(book_id, chapter_index);
             CREATE INDEX IF NOT EXISTS idx_download_tasks_status ON download_tasks(status);
             CREATE INDEX IF NOT EXISTS idx_ai_conversations_book ON ai_conversations(book_id, created_at DESC);
             CREATE INDEX IF NOT EXISTS idx_tts_cache_hash_voice ON tts_audio_cache(text_hash, voice);",
        );
        let _ = conn.execute_batch(&format!("PRAGMA user_version = {};", SCHEMA_VERSION));
    }

    let _ = conn.execute(
        "UPDATE books SET status = 'failed', import_step = '导入中断',
         import_error = CASE WHEN import_error = '' THEN '服务重启或上传意外中断，请删除后重新导入' ELSE import_error END
         WHERE status = 'importing'",
        [],
    );
}
