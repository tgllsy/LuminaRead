use axum::{
    body::{to_bytes, Body},
    http::{header, Method, Request, StatusCode},
    Router,
};
use serde_json::{json, Value};
use std::path::PathBuf;
use tower::Service;

use luminaread::config::{set_global_config, AppConfig};
use luminaread::infra::db::{init_schema, DbContext};
use luminaread::transport::{build_router, AppState};

static GLOBAL_CFG_LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

struct TestHarness {
    app: Router,
    temp_dir: PathBuf,
    config: AppConfig,
    _guard: tokio::sync::MutexGuard<'static, ()>,
}

impl TestHarness {
    async fn new(admin_token: &str) -> Self {
        let guard = GLOBAL_CFG_LOCK.lock().await;
        let unique = format!(
            "luminaread_contract_test_{}_{}",
            std::process::id(),
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        );
        let temp_dir = std::env::temp_dir().join(unique);
        let books_dir = temp_dir.join("books");
        let covers_dir = temp_dir.join("covers");
        let pdf_cache_dir = temp_dir.join("pdf_cache");
        let tts_cache_dir = temp_dir.join("tts_cache");
        for d in [&temp_dir, &books_dir, &covers_dir, &pdf_cache_dir, &tts_cache_dir] {
            std::fs::create_dir_all(d).expect("create temp test dirs");
        }

        let mut config = AppConfig::default_resolved();
        config.data_dir = temp_dir.clone();
        config.db_path = temp_dir.join("luminaread.db");
        config.books_dir = books_dir;
        config.covers_dir = covers_dir;
        config.pdf_cache_dir = pdf_cache_dir;
        config.tts_cache_dir = tts_cache_dir;
        config.admin_token = admin_token.to_string();
        config.ai.api_key = "sk-secret-test-key".to_string();
        set_global_config(config.clone());

        let db = DbContext::new(&config.db_path).expect("init sqlite db");
        db.interact(|conn| init_schema(conn))
            .await
            .expect("init schema");

        let state = AppState::new(db, config.clone());
        let app = build_router(state);

        Self {
            app,
            temp_dir,
            config,
            _guard: guard,
        }
    }

    async fn send(&mut self, req: Request<Body>) -> (StatusCode, axum::http::HeaderMap, Vec<u8>) {
        std::future::poll_fn(|cx| Service::<Request<Body>>::poll_ready(&mut self.app, cx))
            .await
            .expect("router ready");
        let resp = Service::<Request<Body>>::call(&mut self.app, req)
            .await
            .expect("router call");
        let status = resp.status();
        let headers = resp.headers().clone();
        let bytes = to_bytes(resp.into_body(), 10 * 1024 * 1024)
            .await
            .expect("read body")
            .to_vec();
        (status, headers, bytes)
    }

    async fn get_json(&mut self, uri: &str) -> (StatusCode, Value) {
        let req = Request::builder()
            .method(Method::GET)
            .uri(uri)
            .body(Body::empty())
            .unwrap();
        let (status, _, bytes) = self.send(req).await;
        let val = serde_json::from_slice(&bytes).unwrap_or(Value::Null);
        (status, val)
    }

    async fn post_json(&mut self, uri: &str, body: Value) -> (StatusCode, Value) {
        let req = Request::builder()
            .method(Method::POST)
            .uri(uri)
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(body.to_string()))
            .unwrap();
        let (status, _, bytes) = self.send(req).await;
        let val = serde_json::from_slice(&bytes).unwrap_or(Value::Null);
        (status, val)
    }

    async fn put_json(&mut self, uri: &str, body: Value) -> (StatusCode, Value) {
        let req = Request::builder()
            .method(Method::PUT)
            .uri(uri)
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(body.to_string()))
            .unwrap();
        let (status, _, bytes) = self.send(req).await;
        let val = serde_json::from_slice(&bytes).unwrap_or(Value::Null);
        (status, val)
    }
}

impl Drop for TestHarness {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.temp_dir);
    }
}

#[tokio::test]
async fn contract_health_stats_and_seeded_libraries() {
    let mut h = TestHarness::new("").await;

    let (status, health) = h.get_json("/api/health").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(health["ok"], true);
    assert!(health["heatmap"].is_array());

    let (status, libs) = h.get_json("/api/libraries").await;
    assert_eq!(status, StatusCode::OK);
    let arr = libs["libraries"].as_array().expect("libraries array");
    assert!(arr.iter().any(|l| l["id"] == "lib-default"));

    // Create -> Update -> Delete custom library
    let (status, created) = h
        .post_json(
            "/api/libraries",
            json!({ "name": "架构书单", "icon": "🏛️", "color": "#0f766e", "description": "治理测试" }),
        )
        .await;
    assert_eq!(status, StatusCode::CREATED);
    let lib_id = created["library"]["id"].as_str().expect("library id").to_string();

    let (status, updated) = h
        .put_json(
            &format!("/api/libraries/{}", lib_id),
            json!({ "name": "架构精选", "icon": "⚡", "color": "#2563eb", "description": "已更新" }),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(updated["library"]["name"], "架构精选");

    let req = Request::builder()
        .method(Method::DELETE)
        .uri(format!("/api/libraries/{}", lib_id))
        .body(Body::empty())
        .unwrap();
    let (status, _, _) = h.send(req).await;
    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn contract_error_envelope_and_security_guards() {
    let mut h = TestHarness::new("top-secret-token").await;

    // 1. Canonical AppError JSON envelope on missing book
    let (status, body) = h.get_json("/api/books/book-does-not-exist").await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["ok"], false);
    assert_eq!(body["code"], "BOOK_NOT_FOUND");
    assert!(body["message"].is_string());

    // 2. Unknown API route returns 404 JSON
    let (status, body) = h.get_json("/api/no-such-endpoint").await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["error"], "Not found");

    // 3. Static /data/ traversal & database leakage blocked
    let req = Request::builder()
        .method(Method::GET)
        .uri("/data/luminaread.db")
        .body(Body::empty())
        .unwrap();
    let (status, _, _) = h.send(req).await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    // 4. Config endpoint masks API key
    let (status, cfg) = h.get_json("/api/config").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(cfg["ai"]["api_key"], "******");

    // 5. Admin auth rejects missing token and accepts valid x-admin-token
    let req_unauth = Request::builder()
        .method(Method::POST)
        .uri("/api/admin/reload")
        .body(Body::empty())
        .unwrap();
    let (status, _, bytes) = h.send(req_unauth).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    let err: Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(err["code"], "UNAUTHORIZED");

    let req_auth = Request::builder()
        .method(Method::POST)
        .uri("/api/admin/reload")
        .header("x-admin-token", "top-secret-token")
        .body(Body::empty())
        .unwrap();
    let (status, _, _) = h.send(req_auth).await;
    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn contract_tts_voices_and_book_range_streaming_and_export() {
    let mut h = TestHarness::new("").await;

    // 1. TTS voices endpoint uses TtsService::get_cache_stats (no inline SQL in handler)
    let (status, tts) = h.get_json("/api/tts/voices").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(tts["ok"], true);
    assert!(tts["voices"].is_array());
    assert_eq!(tts["cache_stats"]["cached_clips"], 0);

    // 2. Chunk upload a small TXT book -> complete -> verify Range streaming, highlights, export
    let sample_text = "第一章 架构降熵\n\n复杂性是软件工程的最大敌人，深模块封装复杂性。";
    let (status, init) = h
        .post_json(
            "/api/books/upload/init",
            json!({
                "filename": "architecture_guide.txt",
                "fileSize": sample_text.len(),
                "category": "工程",
                "library_id": "lib-default"
            }),
        )
        .await;
    assert_eq!(status, StatusCode::CREATED);
    let book_id = init["bookId"].as_str().expect("bookId").to_string();

    let chunk_req = Request::builder()
        .method(Method::POST)
        .uri(format!(
            "/api/books/upload/chunk?book_id={}&chunk_index=0&total_chunks=1",
            book_id
        ))
        .header(header::CONTENT_TYPE, "application/octet-stream")
        .body(Body::from(sample_text.as_bytes().to_vec()))
        .unwrap();
    let (status, _, _) = h.send(chunk_req).await;
    assert_eq!(status, StatusCode::OK);

    let (status, completed) = h
        .post_json("/api/books/upload/complete", json!({ "bookId": book_id }))
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(completed["ok"], true);

    // 3. Verify canonical RFC 7233 HTTP Range streaming on /api/books/:id/file
    let range_req = Request::builder()
        .method(Method::GET)
        .uri(format!("/api/books/{}/file", book_id))
        .header(header::RANGE, "bytes=0-11")
        .body(Body::empty())
        .unwrap();
    let (status, headers, bytes) = h.send(range_req).await;
    assert_eq!(status, StatusCode::PARTIAL_CONTENT);
    assert_eq!(bytes.len(), 12);
    assert_eq!(bytes, &sample_text.as_bytes()[..12]);
    assert_eq!(headers.get(header::ACCEPT_RANGES).unwrap(), "bytes");
    assert!(headers
        .get(header::CONTENT_RANGE)
        .unwrap()
        .to_str()
        .unwrap()
        .starts_with("bytes 0-11/"));

    // Unsatisfiable range returns 416
    let bad_range_req = Request::builder()
        .method(Method::GET)
        .uri(format!("/api/books/{}/file", book_id))
        .header(header::RANGE, "bytes=999999-")
        .body(Body::empty())
        .unwrap();
    let (status, _, _) = h.send(bad_range_req).await;
    assert_eq!(status, StatusCode::RANGE_NOT_SATISFIABLE);

    // 4. Create highlight + verify Markdown export service
    let (status, hl) = h
        .post_json(
            &format!("/api/books/{}/highlights", book_id),
            json!({
                "chapter_index": 0,
                "chapter_title": "第一章 架构降熵",
                "selected_text": "深模块封装复杂性",
                "color": "yellow",
                "note": "核心工程原则"
            }),
        )
        .await;
    assert_eq!(status, StatusCode::CREATED);
    assert!(hl["highlight"]["id"].is_string());

    let (status, md) = h
        .get_json(&format!("/api/export/markdown/{}", book_id))
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(md["highlights_count"], 1);
    assert!(md["markdown"].as_str().unwrap().contains("深模块封装复杂性"));

    let (status, md_all) = h.get_json("/api/export/markdown/all").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(md_all["book_id"], "all");
    assert_eq!(md_all["highlights_count"], 1);

    // Ensure temp config file didn't leak outside temp_dir
    assert!(h.config.books_dir.starts_with(&h.temp_dir));
}
