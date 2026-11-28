use std::sync::OnceLock;
use std::time::Duration;

pub const DEFAULT_BROWSER_UA: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

static SHARED_HTTP_CLIENT: OnceLock<reqwest::Client> = OnceLock::new();

#[derive(Debug, Clone)]
pub struct HttpClientOptions<'a> {
    pub timeout_secs: u64,
    pub connect_timeout_secs: u64,
    pub proxy_url: Option<&'a str>,
    pub no_proxy: bool,
    pub user_agent: Option<&'a str>,
    pub pool_max_idle_per_host: Option<usize>,
}

impl Default for HttpClientOptions<'_> {
    fn default() -> Self {
        Self {
            timeout_secs: 60,
            connect_timeout_secs: 6,
            proxy_url: None,
            no_proxy: false,
            user_agent: Some(DEFAULT_BROWSER_UA),
            pool_max_idle_per_host: Some(32),
        }
    }
}

/// Shared pooled HTTP client for standard direct requests without custom proxy overrides.
pub fn shared_client() -> &'static reqwest::Client {
    SHARED_HTTP_CLIENT.get_or_init(|| {
        build_client(HttpClientOptions::default()).unwrap_or_default()
    })
}

/// Canonical `reqwest::Client` factory used across AI, TTS, Discovery, and Export services.
pub fn build_client(opts: HttpClientOptions<'_>) -> Option<reqwest::Client> {
    let mut builder = reqwest::Client::builder()
        .timeout(Duration::from_secs(opts.timeout_secs.max(1)))
        .connect_timeout(Duration::from_secs(opts.connect_timeout_secs.max(1)))
        .pool_idle_timeout(Duration::from_secs(90))
        .tcp_nodelay(true);

    if let Some(max_idle) = opts.pool_max_idle_per_host {
        builder = builder.pool_max_idle_per_host(max_idle);
    }
    if let Some(ua) = opts.user_agent {
        builder = builder.user_agent(ua);
    }
    if opts.no_proxy {
        builder = builder.no_proxy();
    } else if let Some(proxy) = opts.proxy_url.map(str::trim).filter(|p| !p.is_empty()) {
        if let Ok(p) = reqwest::Proxy::all(proxy) {
            builder = builder.proxy(p);
        }
    }

    builder.build().ok()
}

/// Returns the shared client when `proxy` is empty and timeout matches defaults;
/// otherwise builds a dedicated client configured with the requested proxy/timeouts.
pub fn client_for_proxy(proxy: &str, timeout_secs: u64, connect_timeout_secs: u64) -> Option<reqwest::Client> {
    let clean = proxy.trim();
    if clean.is_empty() && timeout_secs == 60 && connect_timeout_secs <= 6 {
        return Some(shared_client().clone());
    }
    build_client(HttpClientOptions {
        timeout_secs,
        connect_timeout_secs,
        proxy_url: if clean.is_empty() { None } else { Some(clean) },
        ..HttpClientOptions::default()
    })
}

/// Streams a response body into memory while enforcing a hard upper byte limit.
pub async fn stream_response_capped(
    mut resp: reqwest::Response,
    max_bytes: usize,
) -> Option<Vec<u8>> {
    let mut buf = Vec::new();
    while let Ok(Some(chunk)) = resp.chunk().await {
        if buf.len() + chunk.len() > max_bytes {
            return None;
        }
        buf.extend_from_slice(&chunk);
    }
    if buf.is_empty() {
        None
    } else {
        Some(buf)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_build_default_client_succeeds() {
        assert!(build_client(HttpClientOptions::default()).is_some());
        assert!(client_for_proxy("", 60, 6).is_some());
        assert!(client_for_proxy("http://127.0.0.1:7890", 15, 3).is_some());
    }
}
