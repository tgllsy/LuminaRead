use crate::infra::http::{
    build_client, shared_client, stream_response_capped, HttpClientOptions,
};

use crate::infra::http::is_safe_resolved_url;

async fn fetch_via_custom_builder(
    url: &str,
    proxy: &str,
    timeout_sec: u64,
    max_bytes: usize,
) -> Option<Vec<u8>> {
    let opts = HttpClientOptions {
        timeout_secs: timeout_sec,
        connect_timeout_secs: 6,
        proxy_url: if proxy.is_empty() { None } else { Some(proxy) },
        ..HttpClientOptions::default()
    };

    if let Some(client) = build_client(opts) {
        if let Ok(resp) = client.get(url).send().await {
            if resp.status().is_success() {
                if let Some(bytes) = stream_response_capped(resp, max_bytes).await {
                    return Some(bytes);
                }
            }
        }
    }

    if !proxy.is_empty() {
        let direct_opts = HttpClientOptions {
            timeout_secs: timeout_sec.min(15),
            connect_timeout_secs: 5,
            no_proxy: true,
            ..HttpClientOptions::default()
        };
        if let Some(client) = build_client(direct_opts) {
            if let Ok(resp) = client.get(url).send().await {
                if resp.status().is_success() {
                    if let Some(bytes) = stream_response_capped(resp, max_bytes).await {
                        return Some(bytes);
                    }
                }
            }
        }
    }

    None
}

pub async fn http_fetch_bytes(url: &str, proxy: &str, timeout_sec: u64) -> Option<Vec<u8>> {
    if !is_safe_resolved_url(url) {
        return None;
    }
    let clean_proxy = proxy.trim();
    let max_bytes = 250 * 1024 * 1024;

    if clean_proxy.is_empty() && timeout_sec <= 60 {
        let client = shared_client();
        if let Ok(resp) = client.get(url).send().await {
            if resp.status().is_success() {
                if let Some(bytes) = stream_response_capped(resp, max_bytes).await {
                    return Some(bytes);
                }
            }
        }
    }

    fetch_via_custom_builder(url, clean_proxy, timeout_sec, max_bytes).await
}

pub async fn http_fetch_text(url: &str, proxy: &str, timeout_sec: u64) -> Option<String> {
    let bytes = http_fetch_bytes(url, proxy, timeout_sec).await?;
    Some(String::from_utf8_lossy(&bytes).into_owned())
}

pub fn find_between<'a>(s: &'a str, start_pat: &str, end_pat: &str) -> Option<&'a str> {
    let s_idx = s.find(start_pat)? + start_pat.len();
    let e_idx = s[s_idx..].find(end_pat)? + s_idx;
    Some(&s[s_idx..e_idx])
}
