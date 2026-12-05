use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use serde::Deserialize;
use serde_json::Value;
use crate::domain::entities::conversation::AiConversation;
use crate::error::AppResult;
use crate::transport::state::AppState;

use std::sync::atomic::{AtomicU64, Ordering};
use crate::services::traits::CopilotRequestDto;

static CONV_SEQ: AtomicU64 = AtomicU64::new(1);

#[derive(Deserialize)]
pub struct ConvQuery {
    pub book_id: Option<String>,
    pub q: Option<String>,
}

#[derive(Deserialize)]
pub struct CreateConvPayload {
    pub book_id: Option<String>,
    pub book_title: Option<String>,
    pub book_author: Option<String>,
    pub cover_color: Option<String>,
    pub chapter_index: Option<i64>,
    pub chapter_title: Option<String>,
    pub paragraph_index: Option<i64>,
    pub selected_text: Option<String>,
    pub mode: Option<String>,
    pub question: Option<String>,
    pub answer_title: Option<String>,
    pub answer_content: Option<String>,
    pub engine: Option<String>,
    pub follow_ups: Option<Value>,
    pub saved_highlight_id: Option<String>,
}

#[derive(Deserialize)]
pub struct UpdateConvPayload {
    pub answer_title: Option<String>,
    pub selected_text: Option<String>,
    pub chapter_title: Option<String>,
    pub question: Option<String>,
    pub answer_content: Option<String>,
    pub is_pinned: Option<Value>,
}

#[derive(Deserialize)]
pub struct NotesHubQuery {
    pub book_id: Option<String>,
}

pub async fn ai_copilot(
    State(state): State<AppState>,
    Json(mut payload): Json<CopilotRequestDto>,
) -> AppResult<Json<Value>> {
    if let Some(ref mut q) = payload.question {
        if q.chars().count() > 4000 {
            *q = q.chars().take(4000).collect();
        }
    }
    if let Some(ref mut sel) = payload.selected_text {
        if sel.chars().count() > 8000 {
            *sel = sel.chars().take(8000).collect();
        }
    }
    if let Some(ref mut hist) = payload.history {
        if hist.len() > 20 {
            let drain_count = hist.len() - 20;
            hist.drain(0..drain_count);
        }
        for item in hist.iter_mut() {
            if item.content.chars().count() > 4000 {
                item.content = item.content.chars().take(4000).collect();
            }
        }
    }
    let res = state.ai_service.copilot(payload).await?;
    Ok(Json(res))
}

pub async fn list_conversations(
    Query(query): Query<ConvQuery>,
    State(state): State<AppState>,
) -> AppResult<Json<Value>> {
    let convs = state.ai_service.list_conversations(query.book_id.as_deref(), query.q.as_deref()).await?;
    let conv_list: Vec<Value> = convs.into_iter().map(|c| c.to_json()).collect();
    Ok(Json(serde_json::json!({ "conversations": conv_list })))
}

pub async fn create_conversation(
    State(state): State<AppState>,
    Json(p): Json<CreateConvPayload>,
) -> AppResult<impl IntoResponse> {
    let now = chrono::Local::now().to_rfc3339();
    let seq = CONV_SEQ.fetch_add(1, Ordering::Relaxed) % 10000;
    let id = format!("conv_{}_{:04}", chrono::Local::now().timestamp_millis(), seq);
    let mode = p.mode.unwrap_or_else(|| {
        if p.question.as_deref().unwrap_or("").trim().is_empty() {
            "explain".into()
        } else {
            "custom".into()
        }
    });
    let ch_idx = p.chapter_index.unwrap_or(0).max(0);

    let conv = AiConversation {
        id,
        book_id: p.book_id,
        book_title: p.book_title.unwrap_or_default(),
        book_author: p.book_author,
        cover_color: p.cover_color,
        chapter_index: ch_idx,
        chapter_title: p.chapter_title,
        paragraph_index: p.paragraph_index.unwrap_or(0),
        selected_text: p.selected_text,
        mode,
        question: p.question.unwrap_or_default(),
        answer_title: p.answer_title.unwrap_or_default(),
        answer_content: p.answer_content.unwrap_or_default(),
        engine: p.engine,
        follow_ups_json: p.follow_ups.map(|v| v.to_string()),
        is_pinned: false,
        saved_highlight_id: p.saved_highlight_id,
        created_at: now.clone(),
        updated_at: now,
    };

    let created = state.ai_service.create_conversation(conv).await?;
    Ok((
        StatusCode::CREATED,
        Json(serde_json::json!({ "ok": true, "conversation": created.to_json() })),
    ))
}

pub async fn update_conversation(
    Path(id): Path<String>,
    State(state): State<AppState>,
    Json(p): Json<UpdateConvPayload>,
) -> AppResult<Json<Value>> {
    let is_pinned_bool = p.is_pinned.and_then(|v| {
        if let Some(b) = v.as_bool() {
            Some(b)
        } else if let Some(i) = v.as_i64() {
            Some(i != 0)
        } else {
            None
        }
    });

    let fields = crate::services::traits::UpdateConvFields {
        answer_title: p.answer_title,
        selected_text: p.selected_text,
        chapter_title: p.chapter_title,
        question: p.question,
        answer_content: p.answer_content,
        is_pinned: is_pinned_bool,
    };

    let updated = state.ai_service.update_conversation(&id, fields).await?;
    Ok(Json(serde_json::json!({ "ok": true, "conversation": updated.to_json() })))
}

pub async fn delete_conversation(
    Path(id): Path<String>,
    State(state): State<AppState>,
) -> AppResult<Json<Value>> {
    state.ai_service.delete_conversation(&id).await?;
    Ok(Json(serde_json::json!({ "ok": true })))
}

pub async fn get_notes_hub(
    Query(q): Query<NotesHubQuery>,
    State(state): State<AppState>,
) -> AppResult<Json<Value>> {
    let hub = state.ai_service.get_notes_hub(q.book_id.as_deref()).await?;
    Ok(Json(hub))
}
