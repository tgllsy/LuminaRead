use axum::{
    body::Body,
    http::{header, HeaderMap, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
};
use std::path::Path;
use tokio::fs::File;
use tokio::io::{AsyncReadExt, AsyncSeekExt, SeekFrom};
use tokio_util::io::ReaderStream;

pub fn guess_mime_type(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_lowercase()
        .as_str()
    {
        "html" | "htm" => "text/html; charset=utf-8",
        "js" | "mjs" => "application/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json; charset=utf-8",
        "pdf" => "application/pdf",
        "epub" => "application/epub+zip",
        "mobi" => "application/x-mobipocket-ebook",
        "azw3" => "application/vnd.amazon.ebook",
        "jpg" | "jpeg" => "image/jpeg",
        "png" => "image/png",
        "svg" => "image/svg+xml",
        "webp" => "image/webp",
        "ico" => "image/x-icon",
        "woff" => "font/woff",
        "woff2" => "font/woff2",
        "ttf" => "font/ttf",
        "otf" => "font/otf",
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "ogg" => "audio/ogg",
        "m4a" => "audio/mp4",
        "aac" => "audio/aac",
        "txt" => "text/plain; charset=utf-8",
        "md" => "text/markdown; charset=utf-8",
        "apk" => "application/vnd.android.package-archive",
        _ => "application/octet-stream",
    }
}

#[derive(Debug, PartialEq, Eq)]
pub enum RangeResult {
    None,
    Satisfiable(u64, u64),
    Unsatisfiable,
}

pub fn parse_range_header(range_str: &str, total_size: u64) -> RangeResult {
    let clean = range_str.trim();
    if !clean.starts_with("bytes=") {
        return RangeResult::None;
    }
    if total_size == 0 {
        return RangeResult::Unsatisfiable;
    }
    let val = &clean[6..];

    if let Some(suffix_str) = val.strip_prefix('-') {
        if let Ok(suffix) = suffix_str.parse::<u64>() {
            if suffix == 0 {
                return RangeResult::Unsatisfiable;
            }
            let start = total_size.saturating_sub(suffix);
            let end = total_size.saturating_sub(1);
            return RangeResult::Satisfiable(start, end);
        }
        return RangeResult::None;
    }

    let parts: Vec<&str> = val.split('-').collect();
    if parts.len() != 2 {
        return RangeResult::None;
    }

    let start: u64 = match parts[0].parse() {
        Ok(s) => s,
        Err(_) => return RangeResult::None,
    };

    if start >= total_size {
        return RangeResult::Unsatisfiable;
    }

    let mut end: u64 = if parts[1].is_empty() {
        total_size.saturating_sub(1)
    } else {
        match parts[1].parse() {
            Ok(e) => e,
            Err(_) => return RangeResult::None,
        }
    };

    if end >= total_size {
        end = total_size.saturating_sub(1);
    }

    if start <= end {
        RangeResult::Satisfiable(start, end)
    } else {
        RangeResult::Unsatisfiable
    }
}

pub async fn serve_file_streaming(path: &Path, headers: &HeaderMap) -> Response {
    serve_file_streaming_with_options(path, headers, None, None).await
}

pub async fn serve_file_streaming_with_cache(
    path: &Path,
    headers: &HeaderMap,
    cache_control: Option<&str>,
) -> Response {
    serve_file_streaming_with_options(path, headers, None, cache_control).await
}

/// Canonical streaming file response supporting RFC 7233 HTTP Range requests,
/// optional MIME override, and Cache-Control headers.
pub async fn serve_file_streaming_with_options(
    path: &Path,
    headers: &HeaderMap,
    content_type_override: Option<&'static str>,
    cache_control: Option<&str>,
) -> Response {
    let mut file = match File::open(path).await {
        Ok(f) => f,
        Err(_) => return StatusCode::NOT_FOUND.into_response(),
    };

    let total_size = match file.metadata().await {
        Ok(m) => m.len(),
        Err(_) => return StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    };

    let mime_type = content_type_override.unwrap_or_else(|| guess_mime_type(path));

    if let Some(range_val) = headers.get(header::RANGE).and_then(|v| v.to_str().ok()) {
        match parse_range_header(range_val, total_size) {
            RangeResult::Satisfiable(start, end) => {
                let length = end - start + 1;
                if file.seek(SeekFrom::Start(start)).await.is_ok() {
                    let body = Body::from_stream(ReaderStream::with_capacity(file.take(length), 64 * 1024));
                    let mut resp_headers = build_base_headers(mime_type, length, cache_control);
                    if let Ok(cr) = HeaderValue::from_str(&format!("bytes {}-{}/{}", start, end, total_size)) {
                        resp_headers.insert(header::CONTENT_RANGE, cr);
                    }
                    return (StatusCode::PARTIAL_CONTENT, resp_headers, body).into_response();
                }
                return StatusCode::INTERNAL_SERVER_ERROR.into_response();
            }
            RangeResult::Unsatisfiable => {
                let mut resp_headers = HeaderMap::new();
                if let Ok(cr) = HeaderValue::from_str(&format!("bytes */{}", total_size)) {
                    resp_headers.insert(header::CONTENT_RANGE, cr);
                }
                resp_headers.insert(header::ACCEPT_RANGES, HeaderValue::from_static("bytes"));
                return (StatusCode::RANGE_NOT_SATISFIABLE, resp_headers).into_response();
            }
            RangeResult::None => {}
        }
    }

    let body = Body::from_stream(ReaderStream::with_capacity(file, 64 * 1024));
    let resp_headers = build_base_headers(mime_type, total_size, cache_control);
    (StatusCode::OK, resp_headers, body).into_response()
}

fn build_base_headers(
    mime_type: &'static str,
    content_length: u64,
    cache_control: Option<&str>,
) -> HeaderMap {
    let mut resp_headers = HeaderMap::new();
    resp_headers.insert(header::CONTENT_TYPE, HeaderValue::from_static(mime_type));
    resp_headers.insert(header::ACCEPT_RANGES, HeaderValue::from_static("bytes"));
    resp_headers.insert(header::CONTENT_LENGTH, content_length.into());
    if let Some(cc) = cache_control {
        if let Ok(val) = HeaderValue::from_str(cc) {
            resp_headers.insert(header::CACHE_CONTROL, val);
        }
    }
    resp_headers
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_range_header() {
        let total = 1000;
        assert_eq!(parse_range_header("bytes=0-15", total), RangeResult::Satisfiable(0, 15));
        assert_eq!(parse_range_header("bytes=100-", total), RangeResult::Satisfiable(100, 999));
        assert_eq!(parse_range_header("bytes=-500", total), RangeResult::Satisfiable(500, 999));
        assert_eq!(parse_range_header("bytes=500-400", total), RangeResult::Unsatisfiable);
        assert_eq!(parse_range_header("bytes=2000-", total), RangeResult::Unsatisfiable);
        assert_eq!(parse_range_header("bytes=0-0", 0), RangeResult::Unsatisfiable);
        assert_eq!(parse_range_header("items=0-5", total), RangeResult::None);
    }
}
