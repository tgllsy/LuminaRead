use axum::{
    extract::{Path, State},
    http::{header, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use chrono::Local;
use serde_json::Value;

use crate::error::{AppResult, DomainError};
use crate::services::export_service;
use crate::transport::state::AppState;

pub fn verify_admin_auth(headers: &HeaderMap) -> AppResult<()> {
    let cfg = crate::config::current_config();
    let expected = cfg.admin_token.trim();
    if !expected.is_empty() {
        let provided = headers
            .get("x-admin-token")
            .and_then(|h| h.to_str().ok())
            .or_else(|| {
                headers
                    .get(header::AUTHORIZATION)
                    .and_then(|h| h.to_str().ok())
                    .and_then(|h| h.strip_prefix("Bearer "))
            });
        let matched = provided
            .map(|p| {
                let (a, b) = (p.as_bytes(), expected.as_bytes());
                a.len() == b.len() && a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
            })
            .unwrap_or(false);
        if !matched {
            return Err(DomainError::Unauthorized(
                "缺少有效的管理员授权令牌 (ADMIN_TOKEN)".to_string(),
            )
            .into());
        }
    }
    Ok(())
}

pub async fn get_health(State(state): State<AppState>) -> AppResult<Json<Value>> {
    let stats = state.book_service.get_stats_overview().await?;
    Ok(Json(stats))
}

pub async fn admin_reload(headers: HeaderMap) -> AppResult<Json<Value>> {
    verify_admin_auth(&headers)?;
    let current = crate::config::current_config();
    if current.config_file.exists() {
        let reloaded = crate::config::AppConfig::load();
        crate::config::set_global_config(reloaded);
    }
    Ok(Json(serde_json::json!({
        "ok": true,
        "reloaded_at": Local::now().to_rfc3339()
    })))
}

pub async fn admin_reparse_all(
    headers: HeaderMap,
    State(state): State<AppState>,
) -> AppResult<Json<Value>> {
    verify_admin_auth(&headers)?;
    let res = state.book_service.reparse_all_books().await?;
    Ok(Json(res))
}

pub async fn get_stats_overview(State(state): State<AppState>) -> AppResult<Json<Value>> {
    let stats = state.book_service.get_stats_overview().await?;
    Ok(Json(stats))
}

pub async fn record_session(
    State(state): State<AppState>,
    Json(p): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let book_id = p
        .get("book_id")
        .and_then(|v| v.as_str())
        .unwrap_or("book-solitude");
    let duration = p
        .get("duration_seconds")
        .and_then(|v| v.as_i64())
        .unwrap_or(60);
    let res = state.book_service.record_session(book_id, duration).await?;
    Ok((StatusCode::CREATED, Json(res)))
}

pub async fn export_markdown(
    Path(id): Path<String>,
    State(state): State<AppState>,
) -> AppResult<Response> {
    let payload = export_service::export_markdown(
        state.book_service.as_ref(),
        state.reader_service.as_ref(),
        state.ai_service.as_ref(),
        &id,
    )
    .await?;
    Ok(Json(payload).into_response())
}

pub async fn export_lifeos(headers: HeaderMap, State(state): State<AppState>) -> AppResult<Json<Value>> {
    verify_admin_auth(&headers)?;
    Ok(Json(
        export_service::export_lifeos(
            state.reader_service.as_ref(),
            state.ai_service.as_ref(),
        )
        .await,
    ))
}

pub async fn get_system_config() -> Json<Value> {
    Json(crate::config::current_config().to_public_json(true))
}

pub async fn update_system_config(
    headers: HeaderMap,
    Json(payload): Json<Value>,
) -> AppResult<Json<Value>> {
    verify_admin_auth(&headers)?;
    let updated =
        crate::config::update_global_config(&payload).map_err(DomainError::ValidationError)?;
    let mut body = updated.to_public_json(false);
    if let Some(map) = body.as_object_mut() {
        map.insert("updated_at".to_string(), Value::String(Local::now().to_rfc3339()));
    }
    Ok(Json(body))
}

pub async fn clear_system_cache(
    headers: HeaderMap,
    State(state): State<AppState>,
) -> AppResult<Json<Value>> {
    verify_admin_auth(&headers)?;
    let res = state.book_service.clear_system_cache().await?;
    Ok(Json(res))
}
