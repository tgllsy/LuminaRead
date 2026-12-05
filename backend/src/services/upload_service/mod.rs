mod finalize;

use chrono::Local;
use serde_json::Value;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use tokio::io::{AsyncSeekExt, AsyncWriteExt};

use crate::config::AppConfig;
use crate::domain::entities::book::{Book, BookFormat, BookStatus};
use crate::domain::traits::BookRepository;
use crate::error::{AppResult, DomainError, InfraError};
use crate::infra::parser::{infer_title_and_author, parse_book_file};

use finalize::{spawn_fts_indexing, write_pdf_meta_cache};

static UPLOAD_SEQ: AtomicU64 = AtomicU64::new(1);

fn make_safe_book_id(seed: &str) -> String {
    let prefix: String = seed
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .take(4)
        .collect::<String>()
        .to_lowercase();
    let safe_prefix = if prefix.is_empty() { "bk".to_string() } else { prefix };
    let seq = UPLOAD_SEQ.fetch_add(1, Ordering::Relaxed) % 10000;
    format!("book_local_{}_{}_{:04}", Local::now().timestamp_millis(), safe_prefix, seq)
}

pub struct UploadService {
    repo: Arc<dyn BookRepository>,
    config: AppConfig,
}

impl UploadService {
    pub fn new(repo: Arc<dyn BookRepository>, config: AppConfig) -> Self {
        Self { repo, config }
    }

    pub async fn upload_book_raw(
        &self,
        filename: String,
        raw_bytes: Vec<u8>,
        author: Option<String>,
        category: Option<String>,
        lib_id: Option<String>,
    ) -> AppResult<Value> {
        let ext = PathBuf::from(&filename)
            .extension()
            .and_then(|s| s.to_str())
            .unwrap_or("txt")
            .to_lowercase();
        let book_format = BookFormat::from_ext(&ext)?;

        let book_id = make_safe_book_id(&filename);
        let saved_path = self.config.books_dir.join(format!("{}.{}", book_id, ext));
        tokio::fs::write(&saved_path, &raw_bytes).await.map_err(InfraError::Io)?;

        let saved_path_clone = saved_path.clone();
        let filename_clone = filename.clone();
        let covers_dir = self.config.covers_dir.clone();
        let parsed = tokio::task::spawn_blocking(move || {
            parse_book_file(&saved_path_clone, &filename_clone, &covers_dir)
        })
        .await
        .map_err(InfraError::JoinError)?
        .map_err(|e| DomainError::ValidationError(format!("解析书籍失败: {}", e)))?;

        let now = Local::now().to_rfc3339();
        let final_author = author.filter(|a| !a.trim().is_empty()).unwrap_or(parsed.author);
        let chapters_json = serde_json::to_string(&parsed.chapters).unwrap_or_else(|_| "[]".into());

        let book = Book {
            id: book_id.clone(),
            title: parsed.title,
            author: final_author,
            cover_url: parsed.cover_url.unwrap_or_default(),
            cover_color: "#1e40af".into(),
            isbn: parsed.isbn.unwrap_or_default(),
            publisher: parsed.publisher.unwrap_or_else(|| "本地私有书库".into()),
            publish_year: Local::now().format("%Y").to_string(),
            source_type: "local".into(),
            format: book_format,
            file_path: saved_path.to_str().unwrap_or_default().to_string(),
            file_size: raw_bytes.len() as i64,
            word_count: parsed.word_count as i64,
            category: category.unwrap_or_else(|| "本地导入".into()),
            library_id: lib_id.unwrap_or_else(|| "lib-default".into()),
            tags: vec!["本地导入".into(), ext.to_uppercase()],
            status: BookStatus::Unread,
            import_progress: 100,
            import_step: "导入完成".into(),
            import_error: "".into(),
            total_reading_seconds: 0,
            last_read_at: "".into(),
            description: parsed.description.unwrap_or_default(),
            chapters_count: parsed.chapters.len(),
            created_at: now,
            progress: None,
        };

        self.repo.save(&book, &chapters_json).await?;
        if book.format.as_str() == "pdf" {
            write_pdf_meta_cache(&self.config.pdf_cache_dir, &book_id, &book.title, &parsed.chapters).await;
        }

        spawn_fts_indexing(
            Arc::clone(&self.repo),
            book_id,
            book.title.clone(),
            book.author.clone(),
            book.cover_color.clone(),
            parsed.chapters,
        );

        Ok(serde_json::json!({ "ok": true, "book": book }))
    }

    pub async fn init_chunk_upload(
        &self,
        filename: String,
        file_size: i64,
        author: Option<String>,
        category: Option<String>,
        lib_id: Option<String>,
    ) -> AppResult<Value> {
        let ext = PathBuf::from(&filename)
            .extension()
            .and_then(|s| s.to_str())
            .unwrap_or("txt")
            .to_lowercase();
        let book_format = BookFormat::from_ext(&ext)?;

        let (inferred_title, inferred_author) = infer_title_and_author(&filename);
        let title = if inferred_title.is_empty() { filename.clone() } else { inferred_title };
        let final_author = author.filter(|a| !a.trim().is_empty()).unwrap_or(inferred_author);
        let safe_book_id = make_safe_book_id(&title);

        self.cleanup_stale_importing_books().await;

        let saved_path = self.config.books_dir.join(format!("{}.{}", safe_book_id, ext));
        tokio::fs::write(&saved_path, b"").await.map_err(InfraError::Io)?;

        let now = Local::now().to_rfc3339();
        let book = Book {
            id: safe_book_id.clone(),
            title,
            author: final_author,
            cover_url: "".into(),
            cover_color: "#1e40af".into(),
            isbn: "".into(),
            publisher: "本地私有书库".into(),
            publish_year: Local::now().format("%Y").to_string(),
            source_type: "local".into(),
            format: book_format,
            file_path: saved_path.to_str().unwrap_or_default().to_string(),
            file_size,
            word_count: 0,
            category: category.unwrap_or_else(|| "本地导入".into()),
            library_id: lib_id.unwrap_or_else(|| "lib-default".into()),
            tags: vec!["本地导入".into(), ext.to_uppercase()],
            status: BookStatus::Importing,
            import_progress: 3,
            import_step: "正在上传文件 (0%)...".into(),
            import_error: "".into(),
            total_reading_seconds: 0,
            last_read_at: "".into(),
            description: "正在导入与解析书籍内容...".into(),
            chapters_count: 0,
            created_at: now,
            progress: None,
        };

        self.repo.save(&book, "[]").await?;
        Ok(serde_json::json!({ "ok": true, "bookId": safe_book_id, "book": book }))
    }

    async fn cleanup_stale_importing_books(&self) {
        let importing_filter = crate::domain::traits::BookFilter {
            library_id: None,
            status: Some("importing".to_string()),
        };
        if let Ok(importing_books) = self.repo.list(&importing_filter).await {
            let now_ts = Local::now().timestamp_millis();
            for b in importing_books {
                if let Ok(created) = chrono::DateTime::parse_from_rfc3339(&b.created_at) {
                    if now_ts - created.timestamp_millis() > 30 * 60 * 1000 {
                        if !b.file_path.is_empty() {
                            let _ = tokio::fs::remove_file(&b.file_path).await;
                        }
                        let _ = self.repo.delete(&b.id).await;
                    }
                }
            }
        }
    }

    pub async fn append_chunk(
        &self,
        book_id: &str,
        chunk_index: i64,
        total_chunks: i64,
        chunk: Vec<u8>,
        explicit_offset: Option<u64>,
    ) -> AppResult<Value> {
        let book = self
            .repo
            .find_by_id(book_id)
            .await?
            .ok_or_else(|| DomainError::BookNotFound(book_id.to_string()))?;
        if book.status != BookStatus::Importing {
            return Err(DomainError::ValidationError("仅允许向正在导入的书籍追加分片".into()).into());
        }
        let path = PathBuf::from(&book.file_path);

        let mut file = tokio::fs::OpenOptions::new()
            .create(true)
            .write(true)
            .open(&path)
            .await
            .map_err(InfraError::Io)?;

        let current_len = file.metadata().await.map(|m| m.len()).unwrap_or(0);
        let chunk_len = chunk.len() as u64;
        let offset = if let Some(off) = explicit_offset {
            if off > current_len {
                return Err(DomainError::ValidationError(format!(
                    "分片乱序到达：期望偏移量 <= {}，实际为 {}",
                    current_len, off
                ))
                .into());
            }
            off
        } else if chunk_index <= 0 {
            if current_len > 0 {
                let _ = file.set_len(0).await;
            }
            0
        } else if chunk_index + 1 < total_chunks && chunk_len > 0 {
            let exact_offset = (chunk_index as u64) * chunk_len;
            if current_len >= exact_offset { exact_offset } else { current_len }
        } else if book.file_size > 0 && (book.file_size as u64) >= chunk_len {
            let tail_offset = (book.file_size as u64) - chunk_len;
            if current_len >= tail_offset { tail_offset } else { current_len }
        } else {
            current_len
        };

        if offset.saturating_add(chunk_len) > self.config.max_upload_size as u64 {
            return Err(DomainError::ValidationError("上传文件累计体积超过最大限制".into()).into());
        }
        file.seek(std::io::SeekFrom::Start(offset)).await.map_err(InfraError::Io)?;
        file.write_all(&chunk).await.map_err(InfraError::Io)?;

        let progress = (((chunk_index + 1) as f64 / total_chunks.max(1) as f64) * 80.0).round() as i64;
        let step = format!("正在上传文件 ({}%)...", progress);
        if progress % 10 == 0 || chunk_index + 1 >= total_chunks {
            let _ = self.repo.update_import_status(book_id, progress, &step, "importing", "").await;
        }

        Ok(serde_json::json!({
            "ok": true,
            "chunk_index": chunk_index,
            "received_bytes": chunk.len(),
            "progress": progress,
            "step": step
        }))
    }

    pub async fn complete_upload(&self, book_id: &str) -> AppResult<Value> {
        finalize::complete_upload(&self.repo, &self.config, book_id).await
    }

    pub async fn fail_upload(&self, book_id: &str, error: &str) -> AppResult<()> {
        if let Ok(Some(book)) = self.repo.find_by_id(book_id).await {
            if book.status != BookStatus::Importing || book.import_progress >= 85 {
                return Ok(());
            }
            if !book.file_path.is_empty() {
                let _ = tokio::fs::remove_file(&book.file_path).await;
            }
        }
        self.repo.update_import_status(book_id, 0, "导入失败", "failed", error).await
    }
}
