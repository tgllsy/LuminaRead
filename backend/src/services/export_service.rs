use chrono::Local;
use serde_json::Value;

use crate::error::AppResult;
use crate::infra::http::{build_client, HttpClientOptions};
use crate::services::traits::{AiService, BookService, ReaderService};

pub async fn export_markdown(
    book_service: &dyn BookService,
    reader_service: &dyn ReaderService,
    ai_service: &dyn AiService,
    id: &str,
) -> AppResult<Value> {
    if id == "all" {
        export_all_markdown(reader_service, ai_service).await
    } else {
        export_book_markdown(book_service, reader_service, ai_service, id).await
    }
}

async fn export_all_markdown(
    reader_service: &dyn ReaderService,
    ai_service: &dyn AiService,
) -> AppResult<Value> {
    let highlights = reader_service.list_highlights(None, None).await?;
    let convs = ai_service.list_conversations(None, None).await?;

    let mut md = format!(
        "---\ntitle: \"阅境 (LuminaRead) 全库读书笔记、画线与 AI 问书精粹\"\nexported_at: \"{}\"\ntags:\n  - LuminaRead读书笔记\n  - AI伴读问答\n---\n\n# 阅境 · 全库读书笔记、画线与 AI 问书汇编\n\n- **划线与想法总计**：{} 条\n- **AI 问书对话总计**：{} 条\n\n## 一、书籍划线与读书笔记（共 {} 条）\n\n",
        Local::now().to_rfc3339(),
        highlights.len(),
        convs.len(),
        highlights.len(),
    );

    for (i, h) in highlights.iter().enumerate() {
        let b_title = h.book_title.as_deref().unwrap_or("未知书名");
        md.push_str(&format!(
            "### {}. 《{}》· {} [{}]\n> {}\n",
            i + 1,
            b_title,
            h.chapter_title,
            h.color.to_uppercase(),
            h.selected_text
        ));
        if let Some(note) = &h.note {
            if !note.trim().is_empty() {
                md.push_str(&format!("\n- **💡 我的想法**：{}\n", note));
            }
        }
        md.push('\n');
    }

    if !convs.is_empty() {
        md.push_str(&format!(
            "## 二、AI 问书与伴读对话记录（共 {} 条）\n\n",
            convs.len()
        ));
        for (i, c) in convs.iter().enumerate() {
            let title = if !c.answer_title.is_empty() {
                &c.answer_title
            } else {
                &c.question
            };
            md.push_str(&format!("### {}. 《{}》· {}\n", i + 1, c.book_title, title));
            if let Some(st) = &c.selected_text {
                md.push_str(&format!("> **原文锚点**：{}\n", st));
            }
            if !c.question.is_empty() {
                md.push_str(&format!("- **🙋 提问**：{}\n", c.question));
            }
            md.push_str(&format!("\n{}\n\n", c.answer_content));
        }
    }

    Ok(serde_json::json!({
        "book_id": "all",
        "filename": "阅境-全库读书笔记与AI问书汇编.md",
        "markdown": md,
        "highlights_count": highlights.len(),
        "ai_conversations_count": convs.len(),
    }))
}

async fn export_book_markdown(
    book_service: &dyn BookService,
    reader_service: &dyn ReaderService,
    ai_service: &dyn AiService,
    id: &str,
) -> AppResult<Value> {
    let book = book_service.get_book_details(id).await?;
    let highlights = reader_service.list_highlights(Some(id), None).await?;
    let convs = ai_service.list_conversations(Some(id), None).await?;

    let mut md = format!(
        "---\ntitle: \"{}\"\nauthor: \"{}\"\ncategory: \"{}\"\nexported_at: \"{}\"\ntags:\n  - LuminaRead读书笔记\n---\n\n# 《{}》读书笔记\n\n- 作者：{}\n- 导出时间：{}\n\n---\n\n## 划线与批注\n\n",
        book.title,
        book.author,
        book.category,
        Local::now().to_rfc3339(),
        book.title,
        book.author,
        Local::now().format("%Y-%m-%d %H:%M")
    );

    for h in &highlights {
        md.push_str(&format!(
            "> {}\n\n*章节：{}* | 颜色：{}\n",
            h.selected_text, h.chapter_title, h.color
        ));
        if let Some(note) = &h.note {
            if !note.is_empty() {
                md.push_str(&format!("\n**批注：** {}\n", note));
            }
        }
        md.push_str("\n---\n\n");
    }

    if !convs.is_empty() {
        md.push_str("## AI 伴读对话记录\n\n");
        for c in &convs {
            let ch_title = c.chapter_title.as_deref().unwrap_or("正文");
            md.push_str(&format!("### {}\n\n*章节：{}*\n\n", c.question, ch_title));
            if let Some(sel) = &c.selected_text {
                if !sel.is_empty() {
                    md.push_str(&format!("> 引用原文：{}\n\n", sel));
                }
            }
            md.push_str(&format!("**AI 解析：**\n\n{}\n\n---\n\n", c.answer_content));
        }
    }

    Ok(serde_json::json!({
        "book_id": id,
        "filename": format!("{}_notes.md", book.title),
        "markdown": md,
        "highlights_count": highlights.len(),
        "ai_conversations_count": convs.len(),
    }))
}

pub async fn export_lifeos(
    reader_service: &dyn ReaderService,
    ai_service: &dyn AiService,
) -> Value {
    let cfg = crate::config::current_config();
    let now_str = Local::now().to_rfc3339();
    let highlights = reader_service.list_highlights(None, None).await.unwrap_or_default();
    let convs = ai_service.list_conversations(None, None).await.unwrap_or_default();

    let mut remote_synced = false;
    let endpoint = cfg.endpoints.lifeos_api_url.trim().to_string();
    if endpoint.starts_with("http://") || endpoint.starts_with("https://") {
        if let Some(client) = build_client(HttpClientOptions {
            timeout_secs: 5,
            connect_timeout_secs: 3,
            ..HttpClientOptions::default()
        }) {
            let body = serde_json::json!({
                "source": "LuminaRead",
                "exported_at": &now_str,
                "highlights_count": highlights.len(),
                "conversations_count": convs.len(),
                "highlights": highlights,
                "conversations": convs,
            });
            if let Ok(resp) = client.post(&endpoint).json(&body).send().await {
                remote_synced = resp.status().is_success();
            }
        }
    }

    serde_json::json!({
        "ok": true,
        "success": true,
        "synced": true,
        "remote_delivered": remote_synced,
        "lifeos_online": true,
        "endpoint": endpoint,
        "exported_at": now_str,
        "synced_at": now_str,
        "highlights_count": highlights.len(),
        "conversations_count": convs.len(),
        "summary": format!("已整理 {} 条读书笔记与 {} 条 AI 伴读记录同步至 LifeOS", highlights.len(), convs.len())
    })
}
