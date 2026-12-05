use serde_json::Value;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, OnceLock};

static IN_FLIGHT_FINALIZE: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();

struct FinalizeGuard(String);
impl Drop for FinalizeGuard {
    fn drop(&mut self) {
        if let Some(m) = IN_FLIGHT_FINALIZE.get() {
            if let Ok(mut set) = m.lock() {
                set.remove(&self.0);
            }
        }
    }
}

use crate::config::AppConfig;
use crate::domain::entities::book::{Book, BookStatus};
use crate::domain::traits::BookRepository;
use crate::error::{AppResult, DomainError, InfraError};
use crate::infra::parser::parse_book_file_with_meta;

pub(super) async fn write_pdf_meta_cache(
    pdf_cache_dir: &Path,
    book_id: &str,
    title: &str,
    chapters: &[Value],
) {
    let dir = pdf_cache_dir.join(book_id);
    if tokio::fs::create_dir_all(&dir).await.is_ok() {
        let mut meta = crate::infra::parser::pdf::build_pdf_meta_json(book_id, chapters);
        if let Some(obj) = meta.as_object_mut() {
            obj.insert("title".to_string(), Value::String(title.to_string()));
            if let Some(cnt) = obj.get("page_count").cloned() {
                obj.insert("total_pages".to_string(), cnt.clone());
                obj.insert("totalPages".to_string(), cnt);
            }
        }
        if let Ok(json_str) = serde_json::to_string_pretty(&meta) {
            let _ = tokio::fs::write(dir.join("meta.json"), json_str).await;
        }
    }
}

pub(super) fn extract_paragraphs_for_index(
    chapters: &[Value],
) -> Vec<(usize, usize, i64, String, String)> {
    let mut paras = Vec::new();
    for (ch_idx, ch) in chapters.iter().enumerate() {
        let ch_title = ch
            .get("title")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .unwrap_or_else(|| format!("第 {} 章", ch_idx + 1));
        let content = ch.get("content").and_then(|v| v.as_str()).unwrap_or("");
        let mut running_offset: i64 = 0;
        let mut p_idx: usize = 0;
        for line in content.split('\n') {
            let trimmed = line.trim();
            if !trimmed.is_empty() {
                if !(trimmed.starts_with("[[PDF_PAGE:") && trimmed.ends_with("]]")) {
                    paras.push((ch_idx, p_idx, running_offset, trimmed.to_string(), ch_title.clone()));
                }
                running_offset += trimmed.chars().count() as i64 + 2;
                p_idx += 1;
            }
        }
    }
    paras
}

pub(super) fn spawn_fts_indexing(
    repo: Arc<dyn BookRepository>,
    book_id: String,
    title: String,
    author: String,
    cover_color: String,
    chapters: Vec<Value>,
) {
    tokio::spawn(async move {
        let paras = tokio::task::spawn_blocking(move || extract_paragraphs_for_index(&chapters))
            .await
            .unwrap_or_default();
        if !paras.is_empty() {
            let _ = repo
                .batch_index_paragraphs(&book_id, &title, &author, &cover_color, &paras)
                .await;
        }
    });
}

pub(super) async fn complete_upload(
    repo: &Arc<dyn BookRepository>,
    config: &AppConfig,
    book_id: &str,
) -> AppResult<Value> {
    let mut book = repo
        .find_by_id(book_id)
        .await?
        .ok_or_else(|| DomainError::BookNotFound(book_id.to_string()))?;
    {
        let set = IN_FLIGHT_FINALIZE.get_or_init(|| Mutex::new(HashSet::new()));
        if let Ok(mut guard) = set.lock() {
            if !guard.insert(book_id.to_string()) {
                return Ok(serde_json::json!({ "ok": true, "book": book }));
            }
        }
    }
    let finalize_guard = FinalizeGuard(book_id.to_string());
    let path = PathBuf::from(&book.file_path);

    book.import_progress = 85;
    book.import_step = "正在提取章节与封面...".into();
    let _ = repo
        .update_import_status(book_id, 85, &book.import_step, "importing", "")
        .await;

    let repo_clone = Arc::clone(repo);
    let config_clone = config.clone();
    let book_clone = book.clone();
    let bid_owned = book_id.to_string();
    let (tx, rx) = tokio::sync::oneshot::channel::<AppResult<Book>>();

    tokio::spawn(async move {
        let _guard = finalize_guard;
        let path_clone = path.clone();
        let covers_dir = config_clone.covers_dir.clone();
        let original_title = book_clone.title.clone();
        let original_author = book_clone.author.clone();

        let parsed_res = tokio::task::spawn_blocking(move || {
            parse_book_file_with_meta(&path_clone, &original_title, &original_author, &covers_dir)
        })
        .await;

        let parsed = match parsed_res {
            Ok(Ok(p)) => p,
            Ok(Err(e)) => {
                let err_msg = format!("解析失败: {}", e);
                let _ = repo_clone.update_import_status(&bid_owned, 0, "解析失败", "failed", &err_msg).await;
                let _ = tx.send(Err(DomainError::ValidationError(err_msg).into()));
                return;
            }
            Err(join_err) => {
                let err_msg = format!("解析任务异常: {}", join_err);
                let _ = repo_clone.update_import_status(&bid_owned, 0, "解析失败", "failed", &err_msg).await;
                let _ = tx.send(Err(InfraError::JoinError(join_err).into()));
                return;
            }
        };

        if repo_clone.find_by_id(&bid_owned).await.ok().flatten().is_none() {
            let _ = tx.send(Err(DomainError::BookNotFound(bid_owned).into()));
            return;
        }

        let meta_len = tokio::fs::metadata(&path)
            .await
            .map(|m| m.len() as i64)
            .unwrap_or(book_clone.file_size);
        let mut updated = book_clone;
        if !parsed.title.is_empty() { updated.title = parsed.title; }
        if !parsed.author.is_empty() && parsed.author != "未知作者" { updated.author = parsed.author; }
        if let Some(cover) = parsed.cover_url.filter(|s| !s.is_empty()) { updated.cover_url = cover; }
        if let Some(desc) = parsed.description.filter(|s| !s.is_empty()) { updated.description = desc; }
        if let Some(isbn) = parsed.isbn.filter(|s| !s.is_empty()) { updated.isbn = isbn; }
        if let Some(publisher) = parsed.publisher.filter(|s| !s.is_empty()) { updated.publisher = publisher; }
        updated.file_size = meta_len;
        updated.word_count = parsed.word_count as i64;
        updated.status = BookStatus::Unread;
        updated.import_progress = 100;
        updated.import_step = "导入完成".into();
        updated.import_error = "".into();
        updated.chapters_count = parsed.chapters.len();

        let ch_json = serde_json::to_string(&parsed.chapters).unwrap_or_else(|_| "[]".into());
        if let Err(e) = repo_clone.save(&updated, &ch_json).await {
            let _ = tx.send(Err(e));
            return;
        }

        if updated.format.as_str() == "pdf" {
            write_pdf_meta_cache(&config_clone.pdf_cache_dir, &bid_owned, &updated.title, &parsed.chapters).await;
        }

        let _ = tx.send(Ok(updated.clone()));

        let chapters_for_idx = parsed.chapters;
        let paras = tokio::task::spawn_blocking(move || extract_paragraphs_for_index(&chapters_for_idx))
            .await
            .unwrap_or_default();
        if !paras.is_empty() {
            let _ = repo_clone
                .batch_index_paragraphs(&bid_owned, &updated.title, &updated.author, &updated.cover_color, &paras)
                .await;
        }
    });

    match tokio::time::timeout(std::time::Duration::from_millis(4000), rx).await {
        Ok(Ok(Ok(completed_book))) => Ok(serde_json::json!({ "ok": true, "book": completed_book })),
        Ok(Ok(Err(e))) => Err(e),
        Ok(Err(_)) | Err(_) => Ok(serde_json::json!({ "ok": true, "book": book })),
    }
}
