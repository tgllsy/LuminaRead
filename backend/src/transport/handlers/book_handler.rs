use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use serde_json::Value;

use crate::domain::entities::book::{Book, BookFormat};
use crate::domain::traits::BookFilter;
use crate::error::AppResult;
use crate::infra::storage::is_safe_path_segment;
use crate::services::traits::UpdateBookDto;
use crate::transport::file_response::serve_file_streaming_with_options;
use crate::transport::state::AppState;

const BOOK_ASSET_CACHE_CONTROL: &str = "public, max-age=86400";

#[derive(serde::Deserialize)]
pub struct ListBooksQuery {
    pub library_id: Option<String>,
    pub status: Option<String>,
}

#[derive(serde::Deserialize)]
pub struct ContentQuery {
    pub lite: Option<String>,
    pub chapter: Option<usize>,
}

#[derive(serde::Deserialize)]
pub struct ChapterQuery {
    pub bilingual: Option<String>,
}

pub async fn list_books(
    Query(q): Query<ListBooksQuery>,
    State(state): State<AppState>,
) -> AppResult<Json<Value>> {
    let filter = BookFilter {
        library_id: q.library_id,
        status: q.status,
    };
    let books = state.book_service.list_books(filter).await?;
    Ok(Json(serde_json::json!({ "books": books })))
}

pub async fn get_book(
    Path(id): Path<String>,
    State(state): State<AppState>,
) -> AppResult<Json<Book>> {
    let book = state.book_service.get_book_details(&id).await?;
    Ok(Json(book))
}

pub async fn update_book(
    Path(id): Path<String>,
    State(state): State<AppState>,
    Json(dto): Json<UpdateBookDto>,
) -> AppResult<Json<Book>> {
    let book = state.book_service.update_book(&id, dto).await?;
    Ok(Json(book))
}

pub async fn delete_book(
    Path(id): Path<String>,
    State(state): State<AppState>,
) -> AppResult<Json<Value>> {
    state.book_service.delete_book(&id).await?;
    Ok(Json(serde_json::json!({ "ok": true })))
}

pub async fn get_book_content(
    Path(id): Path<String>,
    Query(q): Query<ContentQuery>,
    State(state): State<AppState>,
) -> AppResult<Json<Value>> {
    let is_lite = q.lite.as_deref() == Some("1") || q.lite.as_deref() == Some("true");
    let content = state.book_service.get_book_content(&id, is_lite, q.chapter).await?;
    Ok(Json(content))
}

pub async fn get_book_chapter(
    Path((id, index)): Path<(String, usize)>,
    Query(q): Query<ChapterQuery>,
    State(state): State<AppState>,
) -> AppResult<Json<Value>> {
    let bilingual = q.bilingual.as_deref() != Some("0");
    let chapter = state.book_service.get_book_chapter(&id, index, bilingual).await?;
    Ok(Json(chapter))
}

pub async fn get_pdf_meta(
    Path(id): Path<String>,
    State(state): State<AppState>,
) -> AppResult<Json<Value>> {
    let meta = state.book_service.get_pdf_meta(&id).await?;
    Ok(Json(meta))
}

pub async fn get_pdf_page(
    Path((id, page)): Path<(String, usize)>,
    headers: HeaderMap,
    State(state): State<AppState>,
) -> Response {
    if !is_safe_path_segment(&id) {
        return StatusCode::BAD_REQUEST.into_response();
    }

    match state.book_service.render_pdf_page_image(&id, page).await {
        Ok(Some(jpg_path)) => {
            serve_file_streaming_with_options(
                &jpg_path,
                &headers,
                Some("image/jpeg"),
                Some(BOOK_ASSET_CACHE_CONTROL),
            )
            .await
        }
        Ok(None) => StatusCode::NOT_FOUND.into_response(),
        Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    }
}

pub async fn reparse_book(
    Path(id): Path<String>,
    State(state): State<AppState>,
) -> AppResult<Json<Value>> {
    let book = state.book_service.reparse_book(&id).await?;
    Ok(Json(serde_json::json!({ "ok": true, "book": book })))
}

pub async fn get_book_file(
    Path(id): Path<String>,
    headers: HeaderMap,
    State(state): State<AppState>,
) -> Response {
    if !is_safe_path_segment(&id) {
        return StatusCode::BAD_REQUEST.into_response();
    }

    let book = match state.book_service.get_book_details(&id).await {
        Ok(b) => b,
        Err(_) => return StatusCode::NOT_FOUND.into_response(),
    };

    if book.file_path.is_empty() {
        return StatusCode::NOT_FOUND.into_response();
    }

    let file_path = std::path::Path::new(&book.file_path);
    if !file_path.exists() {
        return StatusCode::NOT_FOUND.into_response();
    }

    let content_type = match book.format {
        BookFormat::Pdf => "application/pdf",
        BookFormat::Epub => "application/epub+zip",
        BookFormat::Mobi => "application/x-mobipocket-ebook",
        BookFormat::Azw3 => "application/vnd.amazon.ebook",
        BookFormat::Txt | BookFormat::Md => "text/plain; charset=utf-8",
    };

    serve_file_streaming_with_options(
        file_path,
        &headers,
        Some(content_type),
        Some(BOOK_ASSET_CACHE_CONTROL),
    )
    .await
}
